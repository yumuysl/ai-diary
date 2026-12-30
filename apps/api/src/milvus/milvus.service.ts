import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import * as milvusSdk from '@zilliz/milvus2-sdk-node';
import type { MilvusClient as MilvusClientInstance } from '@zilliz/milvus2-sdk-node';
import type { MilvusStatusDto } from '@ai-diary/shared';
import { AppError, serviceUnavailable } from '../common/errors.js';
import { getEnv, getNumberEnv, getOptionalEnv } from '../env.js';

const { MilvusClient, DataType, ConsistencyLevelEnum } = milvusSdk;

export interface MilvusChunkRow {
  [key: string]: string | number | number[];
  chunk_id: string;
  embedding: number[];
  entry_id: string;
  chunk_index: number;
  entry_date: string;
  category_id: string;
  title: string;
  content: string;
  content_hash: string;
  created_at: number;
}

export interface MilvusSearchHit {
  chunkId: string;
  entryId: string;
  chunkIndex: number;
  entryDate: string;
  categoryId: string;
  title: string;
  content: string;
  contentHash: string;
  score: number;
}

interface MilvusStatusLike {
  code?: number;
  error_code?: string | number;
  reason?: string;
}

function assertOk(status: MilvusStatusLike | undefined, action: string): void {
  if (!status) return;
  const code = typeof status.code === 'number' ? status.code : 0;
  const hasErrorCode =
    status.error_code !== undefined && status.error_code !== 'Success' && status.error_code !== 0;
  if (code !== 0 || hasErrorCode) {
    throw serviceUnavailable(
      'VECTOR_STORE_UNAVAILABLE',
      `Milvus ${action} 失败：${status.reason || String(status.error_code ?? '未知错误')}`,
    );
  }
}

function escapeFilterValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function sanitizeCollectionName(name: string): string {
  let sanitized = name.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!sanitized || !/[A-Za-z0-9]/.test(sanitized)) sanitized = 'ai_diary';
  if (/^\d/.test(sanitized)) sanitized = `_${sanitized}`;
  return sanitized.slice(0, 120);
}

@Injectable()
export class MilvusService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MilvusService.name);
  private readonly address = getEnv('MILVUS_ADDRESS', '127.0.0.1:19530');
  private readonly token = getOptionalEnv('MILVUS_TOKEN');
  readonly collectionName = sanitizeCollectionName(getEnv('MILVUS_COLLECTION', 'ai_diary'));
  private readonly defaultDimension = getNumberEnv('MILVUS_DEFAULT_DIMENSION', 1536);

  private client: MilvusClientInstance | null = null;
  private connected = false;
  private collectionExists = false;
  private collectionDimension: number | null = null;
  private lastError: string | null = null;
  private initPromise: Promise<void> | null = null;
  private closed = false;

  onModuleInit(): void {
    // 后台初始化，不阻塞 Nest 启动；后续请求会按需重试连接
    void this.initialize().catch((error: unknown) => {
      this.logger.warn(`Milvus 后台初始化失败：${error instanceof Error ? error.message : String(error)}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.closed = true;
    try {
      await this.client?.closeConnection();
    } catch {
      // 忽略关闭异常
    }
  }

  /**
   * 连接 Milvus 并确保集合存在。
   * 集合不存在时使用默认维度创建，后续实际 Embedding 维度不一致时可通过重建索引调整。
   */
  async initialize(): Promise<void> {
    if (this.closed) return;
    if (!this.initPromise) {
      this.initPromise = this.connectAndSync().finally(() => {
        this.initPromise = null;
      });
    }
    return this.initPromise;
  }

  private getClient(): MilvusClientInstance {
    if (!this.client) {
      this.client = new MilvusClient({
        address: this.address,
        ...(this.token ? { token: this.token } : {}),
      });
    }
    return this.client;
  }

  private async connectAndSync(): Promise<void> {
    try {
      const client = this.getClient();
      await client.getVersion();
      this.connected = true;
      this.lastError = null;
      await this.syncCollection(true);
    } catch (error) {
      this.connected = false;
      this.lastError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  private async ensureConnected(): Promise<MilvusClientInstance> {
    if (!this.connected || !this.client) {
      try {
        await this.initialize();
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw serviceUnavailable(
          'VECTOR_STORE_UNAVAILABLE',
          `无法连接 Milvus（${this.address}）：${this.lastError ?? '请检查容器是否运行'}`,
        );
      }
    }
    if (!this.connected || !this.client) {
      throw serviceUnavailable(
        'VECTOR_STORE_UNAVAILABLE',
        `无法连接 Milvus（${this.address}）：${this.lastError ?? '请检查容器是否运行'}`,
      );
    }
    return this.client;
  }

  private async syncCollection(createIfMissing: boolean): Promise<void> {
    const client = await this.ensureConnected();
    const has = await client.hasCollection({ collection_name: this.collectionName });
    this.collectionExists = Boolean(has.value);
    if (!this.collectionExists) {
      this.collectionDimension = null;
      if (createIfMissing) {
        await this.createCollectionWithDimension(this.defaultDimension);
      }
      return;
    }

    const desc = await client.describeCollection({ collection_name: this.collectionName });
    const embeddingField = desc.schema?.fields?.find((field) => field.name === 'embedding');
    const dimParam = embeddingField?.type_params?.find((param) => param.key === 'dim')?.value;
    const rawDim = dimParam ?? (embeddingField as { dim?: string | number } | undefined)?.dim;
    const parsedDim = rawDim !== undefined ? Number(rawDim) : NaN;
    this.collectionDimension = Number.isFinite(parsedDim) ? parsedDim : null;

    const loadState = await client.getLoadState({ collection_name: this.collectionName });
    if (!String(loadState.state).includes('Loaded')) {
      await client.loadCollection({ collection_name: this.collectionName });
      await this.waitUntilLoaded();
    }
  }

  private async waitUntilLoaded(): Promise<void> {
    const client = await this.ensureConnected();
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const state = await client.getLoadState({ collection_name: this.collectionName });
      if (String(state.state).includes('Loaded')) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  private async createCollectionWithDimension(dimension: number): Promise<void> {
    const client = await this.ensureConnected();
    const fields = [
      { name: 'chunk_id', data_type: DataType.VarChar, is_primary_key: true, max_length: 64 },
      { name: 'embedding', data_type: DataType.FloatVector, dim: dimension },
      { name: 'entry_id', data_type: DataType.VarChar, max_length: 64 },
      { name: 'chunk_index', data_type: DataType.Int64 },
      { name: 'entry_date', data_type: DataType.VarChar, max_length: 10 },
      { name: 'category_id', data_type: DataType.VarChar, max_length: 64 },
      { name: 'title', data_type: DataType.VarChar, max_length: 256 },
      { name: 'content', data_type: DataType.VarChar, max_length: 4096 },
      { name: 'content_hash', data_type: DataType.VarChar, max_length: 64 },
      { name: 'created_at', data_type: DataType.Int64 },
    ];

    await client.createCollection({
      collection_name: this.collectionName,
      fields,
      enable_dynamic_field: false,
    });

    await client.createIndex({
      collection_name: this.collectionName,
      field_name: 'embedding',
      index_type: 'AUTOINDEX',
      metric_type: 'COSINE',
      params: {},
    });

    for (const fieldName of ['entry_id', 'entry_date']) {
      try {
        await client.createIndex({
          collection_name: this.collectionName,
          field_name: fieldName,
          index_type: 'INVERTED',
          params: {},
        });
      } catch (error) {
        this.logger.warn(
          `Milvus 标量索引 ${fieldName} 创建失败（不影响主流程）：${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    await client.loadCollection({ collection_name: this.collectionName });
    await this.waitUntilLoaded();

    this.collectionExists = true;
    this.collectionDimension = dimension;
  }

  async ensureCollection(dimension: number, recreate = false): Promise<void> {
    if (!Number.isInteger(dimension) || dimension <= 0) {
      throw new AppError(400, 'INVALID_EMBEDDING_DIMENSION', 'Embedding 返回了无效的向量维度');
    }
    const client = await this.ensureConnected();
    await this.syncCollection(true);

    if (this.collectionExists && !recreate) {
      if (this.collectionDimension !== null && this.collectionDimension !== dimension) {
        throw new AppError(
          409,
          'EMBEDDING_DIMENSION_MISMATCH',
          `Milvus 集合「${this.collectionName}」当前维度为 ${this.collectionDimension}，与当前 Embedding 模型维度 ${dimension} 不一致，请前往设置页重建全部索引。`,
        );
      }
      return;
    }

    if (this.collectionExists && recreate) {
      await client.dropCollection({ collection_name: this.collectionName });
      this.collectionExists = false;
      this.collectionDimension = null;
    }
    await this.createCollectionWithDimension(dimension);
  }

  async insertChunks(rows: MilvusChunkRow[]): Promise<number> {
    if (rows.length === 0) return 0;
    const client = await this.ensureConnected();
    const result = await client.insert({
      collection_name: this.collectionName,
      data: rows,
    });
    assertOk(result.status, '写入向量');
    if (Array.isArray(result.err_index) && result.err_index.length > 0) {
      throw serviceUnavailable('VECTOR_STORE_UNAVAILABLE', 'Milvus 写入向量时存在失败记录');
    }
    return Number(result.insert_cnt ?? rows.length);
  }

  async deleteEntryVectors(entryId: string): Promise<void> {
    const client = await this.ensureConnected();
    const result = await client.delete({
      collection_name: this.collectionName,
      filter: `entry_id == "${escapeFilterValue(entryId)}"`,
    });
    assertOk(result.status, '删除向量');
  }

  async search(
    vector: number[],
    topK: number,
    dateRange?: { from?: string; to?: string },
  ): Promise<MilvusSearchHit[]> {
    const client = await this.ensureConnected();
    const filters: string[] = [];
    if (dateRange?.from) filters.push(`entry_date >= "${escapeFilterValue(dateRange.from)}"`);
    if (dateRange?.to) filters.push(`entry_date <= "${escapeFilterValue(dateRange.to)}"`);

    const response = await client.search({
      collection_name: this.collectionName,
      data: [vector],
      anns_field: 'embedding',
      limit: topK,
      ...(filters.length > 0 ? { filter: filters.join(' and ') } : {}),
      output_fields: [
        'chunk_id',
        'entry_id',
        'chunk_index',
        'entry_date',
        'category_id',
        'title',
        'content',
        'content_hash',
      ],
      metric_type: 'COSINE',
      params: {},
      consistency_level: ConsistencyLevelEnum.Strong,
    });

    assertOk(response.status, '检索向量');
    const rawResults = Array.isArray(response.results) ? response.results : [];
    return rawResults.map((raw) => {
      const hit = raw as unknown as Record<string, unknown>;
      return {
        chunkId: String(hit.chunk_id ?? hit.id ?? ''),
        entryId: String(hit.entry_id ?? ''),
        chunkIndex: Number(hit.chunk_index ?? 0),
        entryDate: String(hit.entry_date ?? ''),
        categoryId: String(hit.category_id ?? ''),
        title: String(hit.title ?? ''),
        content: String(hit.content ?? ''),
        contentHash: String(hit.content_hash ?? ''),
        score: Number(hit.score ?? 0),
      };
    });
  }

  async getStatus(refresh = true): Promise<MilvusStatusDto> {
    if (refresh && !this.closed) {
      try {
        const client = this.getClient();
        await client.getVersion();
        this.connected = true;
        this.lastError = null;
        await this.syncCollection(false);
      } catch (error) {
        this.connected = false;
        this.lastError = error instanceof Error ? error.message : String(error);
      }
    }
    return {
      connected: this.connected,
      collection: this.collectionName,
      collectionExists: this.connected ? this.collectionExists : false,
      dimension: this.connected ? this.collectionDimension : null,
      detail: this.lastError,
    };
  }

  getCachedStatus(): MilvusStatusDto {
    return {
      connected: this.connected,
      collection: this.collectionName,
      collectionExists: this.connected ? this.collectionExists : false,
      dimension: this.connected ? this.collectionDimension : null,
      detail: this.lastError,
    };
  }

  async health(): Promise<{ connected: boolean; detail?: string }> {
    try {
      const client = await this.ensureConnected();
      await client.getVersion();
      return { connected: true };
    } catch (error) {
      return { connected: false, detail: error instanceof Error ? error.message : String(error) };
    }
  }
}
