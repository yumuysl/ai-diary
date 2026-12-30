import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { utcDateToDateString, type IndexCounts, type ReindexResponse } from '@ai-diary/shared';
import { AppError, conflict, serviceUnavailable } from '../common/errors.js';
import { getOptionalEnv } from '../env.js';
import { MilvusService, type MilvusChunkRow } from '../milvus/milvus.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  SettingsService,
  getEffectiveEmbeddingSignature,
  type ResolvedAiConfig,
} from '../settings/settings.service.js';
import { chunkMarkdown } from './chunk-markdown.js';
import { AiProviderError, OpenAiProvider } from './openai.provider.js';

const EMBED_BATCH_SIZE = 16;
const MAX_ATTEMPTS = 3;

const NON_RETRIABLE_CODES = new Set([
  'AI_AUTH_FAILED',
  'AI_MODEL_NOT_FOUND',
  'AI_INVALID_RESPONSE',
  'EMBEDDING_DIMENSION_MISMATCH',
  'AI_EMBEDDING_NOT_CONFIGURED',
]);

type IndexStateValue = 'pending' | 'indexed' | 'failed' | 'skipped';

interface IndexEntryOptions {
  config?: ResolvedAiConfig;
  force?: boolean;
}

interface StatePatch {
  contentHash?: string | null;
  attempts?: number;
  lastError?: string | null;
  indexedAt?: Date | null;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isNonRetriable(error: unknown): boolean {
  if (error instanceof AppError) {
    const status = error.getStatus();
    if (status >= 400 && status < 500) return true;
  }
  if (error instanceof AiProviderError && NON_RETRIABLE_CODES.has(error.code)) return true;
  return false;
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***').slice(0, 500);
}

@Injectable()
export class IndexingService {
  private readonly logger = new Logger(IndexingService.name);
  private readonly queue = new Set<string>();
  private queueRunning = false;
  private reindexing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly milvus: MilvusService,
    private readonly provider: OpenAiProvider,
  ) {}

  private get backgroundDisabled(): boolean {
    return getOptionalEnv('DISABLE_BACKGROUND_INDEXING') === 'true';
  }

  getReindexing(): boolean {
    return this.reindexing;
  }

  scheduleEntryIndex(entryId: string): void {
    if (this.backgroundDisabled) return;
    this.queue.add(entryId);
    this.kickQueue();
  }

  scheduleEntryDeletion(entryId: string): void {
    if (this.backgroundDisabled) return;
    void this.cleanupDeletedEntry(entryId);
  }

  private kickQueue(): void {
    if (this.queueRunning || this.reindexing) return;
    this.queueRunning = true;
    void this.runQueue().finally(() => {
      this.queueRunning = false;
      if (this.queue.size > 0 && !this.reindexing) {
        this.kickQueue();
      }
    });
  }

  private async runQueue(): Promise<void> {
    while (this.queue.size > 0) {
      if (this.reindexing) return;
      const next = this.queue.values().next();
      if (next.done) break;
      const entryId = next.value;
      this.queue.delete(entryId);
      await this.indexEntryWithRetry(entryId);
    }
  }

  private async setState(
    entryId: string,
    state: IndexStateValue,
    patch: StatePatch = {},
  ): Promise<void> {
    const update: Prisma.EntryIndexStateUncheckedUpdateInput = { state };
    if (patch.contentHash !== undefined) update.contentHash = patch.contentHash;
    if (patch.attempts !== undefined) update.attempts = patch.attempts;
    if (patch.lastError !== undefined) update.lastError = patch.lastError;
    if (patch.indexedAt !== undefined) update.indexedAt = patch.indexedAt;

    const create: Prisma.EntryIndexStateUncheckedCreateInput = {
      entryId,
      state,
      ...(patch.contentHash !== undefined ? { contentHash: patch.contentHash } : {}),
      ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
      ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
      ...(patch.indexedAt !== undefined ? { indexedAt: patch.indexedAt } : {}),
    };

    await this.prisma.entryIndexState.upsert({
      where: { entryId },
      create,
      update,
    });
  }

  private async indexEntryWithRetry(entryId: string, options: IndexEntryOptions = {}): Promise<boolean> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        await this.processEntry(entryId, options);
        return true;
      } catch (error) {
        const message = sanitizeError(error);
        if (isNonRetriable(error) || attempt === MAX_ATTEMPTS) {
          await this.setState(entryId, 'failed', { attempts: attempt, lastError: message });
          this.logger.warn(`日记 ${entryId} 向量索引失败：${message}`);
          return false;
        }
        await this.setState(entryId, 'pending', { attempts: attempt, lastError: message });
        await sleep(300 * attempt);
      }
    }
    return false;
  }

  private async processEntry(entryId: string, options: IndexEntryOptions): Promise<'done' | 'skipped' | 'missing'> {
    const config = options.config ?? (await this.settings.getResolvedAiConfig());
    if (!config.embedding.configured) {
      await this.setState(entryId, 'skipped', {
        attempts: 0,
        lastError: '未配置 Embedding 模型，已跳过向量索引',
      });
      return 'skipped';
    }

    const signature = getEffectiveEmbeddingSignature(config);
    if (!signature) {
      await this.setState(entryId, 'skipped', {
        attempts: 0,
        lastError: '未配置 Embedding 模型，已跳过向量索引',
      });
      return 'skipped';
    }

    if (!options.force) {
      const meta = await this.settings.getIndexMeta();
      if (meta.needsReindex) {
        await this.setState(entryId, 'skipped', {
          attempts: 0,
          lastError: 'Embedding 配置已变更，请先在设置页重建全部索引',
        });
        return 'skipped';
      }
    }

    const entry = await this.prisma.entry.findUnique({ where: { id: entryId } });
    if (!entry) {
      await this.cleanupDeletedEntry(entryId);
      return 'missing';
    }

    const entryDate = utcDateToDateString(entry.entryDate);
    const hash = sha256(
      JSON.stringify({
        title: entry.title,
        content: entry.content,
        entryDate,
        categoryId: entry.categoryId,
      }),
    );

    const currentState = await this.prisma.entryIndexState.findUnique({ where: { entryId } });
    if (!options.force && currentState?.state === 'indexed' && currentState.contentHash === hash) {
      await this.settings.setIndexSignatureIfAbsent(signature);
      return 'done';
    }

    const sourceText = [entry.title ? `# ${entry.title}` : '', entry.content]
      .filter((part) => part.length > 0)
      .join('\n\n')
      .trim();
    if (!sourceText) {
      await this.setState(entryId, 'skipped', {
        attempts: 0,
        lastError: '日记内容为空，已跳过向量索引',
      });
      return 'skipped';
    }

    const chunks = chunkMarkdown(sourceText);
    if (chunks.length === 0) {
      await this.setState(entryId, 'skipped', {
        attempts: 0,
        lastError: '日记内容为空，已跳过向量索引',
      });
      return 'skipped';
    }

    const vectors: number[][] = [];
    for (let offset = 0; offset < chunks.length; offset += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(offset, offset + EMBED_BATCH_SIZE);
      const batchVectors = await this.provider.embed(config.embedding, batch);
      if (batchVectors.length !== batch.length) {
        throw new AiProviderError('AI_INVALID_RESPONSE', 'Embedding 返回的向量数量与请求不一致');
      }
      vectors.push(...batchVectors);
    }

    const dimension = vectors[0]?.length ?? 0;
    if (dimension <= 0 || vectors.some((vector) => vector.length !== dimension)) {
      throw new AiProviderError('AI_INVALID_RESPONSE', 'Embedding 返回了无效或维度不一致的向量');
    }

    await this.milvus.ensureCollection(dimension);

    const nowMs = Date.now();
    const rows: MilvusChunkRow[] = chunks.map((chunk, index) => ({
      chunk_id: `${entry.id}:${index}:${sha256(chunk).slice(0, 12)}`,
      embedding: vectors[index] ?? [],
      entry_id: entry.id,
      chunk_index: index,
      entry_date: entryDate,
      category_id: entry.categoryId,
      title: (entry.title ?? '无题').slice(0, 256),
      content: chunk.slice(0, 4096),
      content_hash: sha256(chunk),
      created_at: nowMs,
    }));

    await this.milvus.deleteEntryVectors(entry.id);
    await this.milvus.insertChunks(rows);

    await this.setState(entryId, 'indexed', {
      contentHash: hash,
      attempts: 0,
      lastError: null,
      indexedAt: new Date(),
    });
    await this.settings.setIndexSignatureIfAbsent(signature);
    await this.settings.updateEmbeddingDimension(dimension);
    return 'done';
  }

  private async cleanupDeletedEntry(entryId: string): Promise<void> {
    try {
      await this.milvus.deleteEntryVectors(entryId);
      await this.settings.removePendingDelete(entryId);
    } catch (error) {
      await this.settings.addPendingDelete(entryId).catch(() => undefined);
      this.logger.warn(`清理日记 ${entryId} 的 Milvus 向量失败，已记录待清理：${sanitizeError(error)}`);
    }
  }

  async flushPendingDeletions(): Promise<void> {
    const pending = await this.settings.getPendingDeletes();
    if (pending.length === 0) return;
    const status = await this.milvus.getStatus(true);
    if (!status.connected || !status.collectionExists) return;
    for (const entryId of pending) {
      try {
        await this.milvus.deleteEntryVectors(entryId);
        await this.settings.removePendingDelete(entryId);
      } catch {
        break;
      }
    }
  }

  async getCounts(): Promise<IndexCounts> {
    const [total, grouped] = await Promise.all([
      this.prisma.entry.count(),
      this.prisma.entryIndexState.groupBy({
        by: ['state'],
        orderBy: { state: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const counts: IndexCounts = { indexed: 0, pending: 0, failed: 0, skipped: 0, total };
    let stateTotal = 0;
    for (const row of grouped) {
      const value = row._count._all;
      stateTotal += value;
      if (row.state === 'indexed' || row.state === 'pending' || row.state === 'failed' || row.state === 'skipped') {
        counts[row.state] = value;
      }
    }
    if (total > stateTotal) {
      counts.pending += total - stateTotal;
    }
    return counts;
  }

  async startReindex(): Promise<ReindexResponse> {
    if (this.reindexing) {
      throw conflict('REINDEX_IN_PROGRESS', '正在重建索引，请稍后再试');
    }
    const config = await this.settings.getResolvedAiConfig();
    if (!config.embedding.configured) {
      throw conflict('AI_EMBEDDING_NOT_CONFIGURED', '请先配置 Embedding 服务与模型后再重建索引');
    }
    const milvusStatus = await this.milvus.getStatus(true);
    if (!milvusStatus.connected) {
      throw serviceUnavailable(
        'VECTOR_STORE_UNAVAILABLE',
        `无法连接 Milvus（${milvusStatus.detail ?? '请检查容器是否运行'}），暂时无法重建索引`,
      );
    }

    this.reindexing = true;
    await this.settings.setIndexLastError(null);
    void this.runReindex(config)
      .catch(async (error: unknown) => {
        const message = sanitizeError(error);
        this.logger.error(`重建向量索引失败：${message}`);
        try {
          await this.settings.setNeedsReindex(true);
          await this.settings.setIndexLastError(message);
        } catch {
          // 忽略二次写入失败
        }
      })
      .finally(() => {
        this.reindexing = false;
        this.kickQueue();
      });

    return { accepted: true, message: '已开始重建全部日记的向量索引，请稍候查看状态' };
  }

  private async runReindex(config: ResolvedAiConfig): Promise<void> {
    const signature = getEffectiveEmbeddingSignature(config);
    if (!signature) throw new Error('Embedding 未配置');

    const probeVectors = await this.provider.embed(config.embedding, ['diary embedding dimension probe']);
    const dimension = probeVectors[0]?.length ?? 0;
    if (!Number.isInteger(dimension) || dimension <= 0) {
      throw new AiProviderError('AI_INVALID_RESPONSE', 'Embedding 返回了无效的向量维度');
    }

    await this.milvus.ensureCollection(dimension, true);
    await this.settings.updateEmbeddingDimension(dimension);
    await this.settings.setNeedsReindex(false);

    // 集合已重建，历史待清理任务不再需要执行
    for (const pendingId of await this.settings.getPendingDeletes()) {
      await this.settings.removePendingDelete(pendingId);
    }

    const entries = await this.prisma.entry.findMany({
      orderBy: [{ createdAt: 'asc' }],
      select: { id: true },
    });

    let failed = 0;
    for (const entry of entries) {
      await this.setState(entry.id, 'pending', { attempts: 0, lastError: null });
      const ok = await this.indexEntryWithRetry(entry.id, { config, force: true });
      if (!ok) failed += 1;
    }

    if (failed > 0) {
      throw new Error(`重建索引完成但有 ${failed} 篇日记失败，请检查失败原因后重试`);
    }

    await this.settings.markReindexComplete(signature, dimension);
  }
}
