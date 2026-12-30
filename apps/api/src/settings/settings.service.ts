import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DEFAULT_TIMEZONE,
  isValidTimeZone,
  type AiSettingsDto,
  type AiSettingsUpdatePayload,
  type EmbeddingMode,
  type GeneralSettingsDto,
} from '@ai-diary/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { CryptoService } from './crypto.service.js';
import { getOptionalEnv } from '../env.js';

export const DEFAULT_CHAT_BASE_URL = 'https://api.openai.com/v1';

const KEYS = {
  timezone: 'general.timezone',
  chatBaseUrl: 'ai.chat.baseUrl',
  chatModel: 'ai.chat.model',
  chatApiKeyEnc: 'ai.chat.apiKeyEnc',
  embeddingMode: 'ai.embedding.mode',
  embeddingBaseUrl: 'ai.embedding.baseUrl',
  embeddingModel: 'ai.embedding.model',
  embeddingApiKeyEnc: 'ai.embedding.apiKeyEnc',
  embeddingDimension: 'ai.embedding.dimension',
  indexSignature: 'ai.index.signature',
  needsReindex: 'ai.index.needsReindex',
  lastReindexAt: 'ai.index.lastReindexAt',
  lastIndexError: 'ai.index.lastError',
  pendingDeletes: 'ai.pendingDeletes',
} as const;

export type SettingKey = (typeof KEYS)[keyof typeof KEYS];

export interface ResolvedChatConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  configured: boolean;
}

export interface ResolvedEmbeddingConfig {
  mode: EmbeddingMode;
  baseUrl: string;
  apiKey: string;
  model: string;
  configured: boolean;
}

export interface ResolvedAiConfig {
  chat: ResolvedChatConfig;
  embedding: ResolvedEmbeddingConfig;
}

export interface IndexMeta {
  signature: string | null;
  needsReindex: boolean;
  lastReindexAt: string | null;
  lastReindexError: string | null;
  dimension: number | null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function getEffectiveEmbeddingSignature(config: ResolvedAiConfig): string | null {
  if (!config.embedding.model) return null;
  return `${config.embedding.baseUrl}|${config.embedding.model}`;
}

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  async getSetting(key: SettingKey): Promise<unknown> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return row?.value ?? null;
  }

  async getSettings(keys: SettingKey[]): Promise<Map<string, unknown>> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: keys } } });
    return new Map(rows.map((row) => [row.key, row.value]));
  }

  async setSetting(key: SettingKey, value: Prisma.InputJsonValue): Promise<void> {
    await this.prisma.setting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }

  async deleteSetting(key: SettingKey): Promise<void> {
    await this.prisma.setting.deleteMany({ where: { key } });
  }

  async getGeneralSettings(): Promise<GeneralSettingsDto> {
    const stored = asString(await this.getSetting(KEYS.timezone));
    if (stored && isValidTimeZone(stored)) {
      return { timezone: stored };
    }
    const envTimezone = getOptionalEnv('APP_TIMEZONE');
    if (envTimezone && isValidTimeZone(envTimezone)) {
      return { timezone: envTimezone };
    }
    let systemTimezone = DEFAULT_TIMEZONE;
    try {
      systemTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
    } catch {
      systemTimezone = DEFAULT_TIMEZONE;
    }
    return { timezone: isValidTimeZone(systemTimezone) ? systemTimezone : DEFAULT_TIMEZONE };
  }

  async updateGeneralSettings(input: { timezone: string }): Promise<GeneralSettingsDto> {
    await this.setSetting(KEYS.timezone, input.timezone);
    return { timezone: input.timezone };
  }

  private async readRawAiSettings(): Promise<{
    chatBaseUrl: string;
    chatModel: string;
    chatApiKey: string;
    embeddingMode: EmbeddingMode;
    embeddingBaseUrl: string;
    embeddingModel: string;
    embeddingApiKey: string;
  }> {
    const map = await this.getSettings([
      KEYS.chatBaseUrl,
      KEYS.chatModel,
      KEYS.chatApiKeyEnc,
      KEYS.embeddingMode,
      KEYS.embeddingBaseUrl,
      KEYS.embeddingModel,
      KEYS.embeddingApiKeyEnc,
    ]);

    const chatApiKey = this.crypto.tryDecrypt(asString(map.get(KEYS.chatApiKeyEnc))) ?? '';
    const embeddingApiKey = this.crypto.tryDecrypt(asString(map.get(KEYS.embeddingApiKeyEnc))) ?? '';
    const modeRaw = asString(map.get(KEYS.embeddingMode));

    return {
      chatBaseUrl: asString(map.get(KEYS.chatBaseUrl)) ?? DEFAULT_CHAT_BASE_URL,
      chatModel: asString(map.get(KEYS.chatModel)) ?? '',
      chatApiKey,
      embeddingMode: modeRaw === 'custom' ? 'custom' : 'reuse',
      embeddingBaseUrl: asString(map.get(KEYS.embeddingBaseUrl)) ?? '',
      embeddingModel: asString(map.get(KEYS.embeddingModel)) ?? '',
      embeddingApiKey,
    };
  }

  async getResolvedAiConfig(): Promise<ResolvedAiConfig> {
    const raw = await this.readRawAiSettings();
    const chatBaseUrl = raw.chatBaseUrl || DEFAULT_CHAT_BASE_URL;
    const chat: ResolvedChatConfig = {
      baseUrl: chatBaseUrl,
      apiKey: raw.chatApiKey,
      model: raw.chatModel,
      configured: Boolean(raw.chatApiKey && raw.chatModel && chatBaseUrl),
    };

    const embeddingBaseUrl =
      raw.embeddingMode === 'custom' ? raw.embeddingBaseUrl || chatBaseUrl : chatBaseUrl;
    const embeddingApiKey =
      raw.embeddingMode === 'custom' ? raw.embeddingApiKey || raw.chatApiKey : raw.chatApiKey;
    const embedding: ResolvedEmbeddingConfig = {
      mode: raw.embeddingMode,
      baseUrl: embeddingBaseUrl,
      apiKey: embeddingApiKey,
      model: raw.embeddingModel,
      configured: Boolean(embeddingApiKey && raw.embeddingModel && embeddingBaseUrl),
    };

    return { chat, embedding };
  }

  async getPublicAiSettings(): Promise<AiSettingsDto> {
    const raw = await this.readRawAiSettings();
    return {
      chat: {
        baseUrl: raw.chatBaseUrl,
        model: raw.chatModel,
        hasApiKey: raw.chatApiKey.length > 0,
        apiKeyMasked: this.crypto.maskApiKey(raw.chatApiKey),
      },
      embedding: {
        mode: raw.embeddingMode,
        baseUrl: raw.embeddingBaseUrl,
        model: raw.embeddingModel,
        hasApiKey: raw.embeddingApiKey.length > 0,
        apiKeyMasked: this.crypto.maskApiKey(raw.embeddingApiKey),
      },
    };
  }

  async updateAiSettings(input: AiSettingsUpdatePayload): Promise<AiSettingsDto> {
    const operations: Prisma.PrismaPromise<unknown>[] = [];

    const upsert = (key: SettingKey, value: Prisma.InputJsonValue): void => {
      operations.push(
        this.prisma.setting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        }),
      );
    };
    const remove = (key: SettingKey): void => {
      operations.push(this.prisma.setting.deleteMany({ where: { key } }));
    };

    if (input.chatBaseUrl !== undefined) {
      upsert(KEYS.chatBaseUrl, input.chatBaseUrl.trim());
    }
    if (input.chatModel !== undefined) {
      const model = input.chatModel?.trim() ?? '';
      if (model) upsert(KEYS.chatModel, model);
      else remove(KEYS.chatModel);
    }
    if (input.clearChatApiKey) {
      remove(KEYS.chatApiKeyEnc);
    }
    if (input.chatApiKey && input.chatApiKey.trim().length > 0) {
      upsert(KEYS.chatApiKeyEnc, this.crypto.encrypt(input.chatApiKey.trim()));
    }
    if (input.embeddingMode !== undefined) {
      upsert(KEYS.embeddingMode, input.embeddingMode);
    }
    if (input.embeddingBaseUrl !== undefined) {
      const url = input.embeddingBaseUrl?.trim() ?? '';
      if (url) upsert(KEYS.embeddingBaseUrl, url);
      else remove(KEYS.embeddingBaseUrl);
    }
    if (input.embeddingModel !== undefined) {
      const model = input.embeddingModel?.trim() ?? '';
      if (model) upsert(KEYS.embeddingModel, model);
      else remove(KEYS.embeddingModel);
    }
    if (input.clearEmbeddingApiKey) {
      remove(KEYS.embeddingApiKeyEnc);
    }
    if (input.embeddingApiKey && input.embeddingApiKey.trim().length > 0) {
      upsert(KEYS.embeddingApiKeyEnc, this.crypto.encrypt(input.embeddingApiKey.trim()));
    }

    if (operations.length > 0) {
      await this.prisma.$transaction(operations);
    }

    // 如果已建立过索引，且 Embedding 目标（服务地址/模型）发生变化，则提示需要重建索引
    const [resolved, meta] = await Promise.all([this.getResolvedAiConfig(), this.getIndexMeta()]);
    const newSignature = getEffectiveEmbeddingSignature(resolved);
    if (meta.signature && newSignature && meta.signature !== newSignature) {
      await this.setSetting(KEYS.needsReindex, true);
      this.logger.log('检测到 Embedding 配置变更，已标记需要重建向量索引');
    }

    return this.getPublicAiSettings();
  }

  async getIndexMeta(): Promise<IndexMeta> {
    const map = await this.getSettings([
      KEYS.indexSignature,
      KEYS.needsReindex,
      KEYS.lastReindexAt,
      KEYS.lastIndexError,
      KEYS.embeddingDimension,
    ]);
    return {
      signature: asString(map.get(KEYS.indexSignature)),
      needsReindex: map.get(KEYS.needsReindex) === true,
      lastReindexAt: asString(map.get(KEYS.lastReindexAt)),
      lastReindexError: asString(map.get(KEYS.lastIndexError)),
      dimension: asNumber(map.get(KEYS.embeddingDimension)),
    };
  }

  async setNeedsReindex(value: boolean): Promise<void> {
    await this.setSetting(KEYS.needsReindex, value);
  }

  async setIndexLastError(message: string | null): Promise<void> {
    if (message) {
      await this.setSetting(KEYS.lastIndexError, message.slice(0, 500));
    } else {
      await this.deleteSetting(KEYS.lastIndexError);
    }
  }

  async markReindexComplete(signature: string, dimension: number): Promise<void> {
    const now = new Date().toISOString();
    await this.prisma.$transaction([
      this.prisma.setting.upsert({
        where: { key: KEYS.indexSignature },
        create: { key: KEYS.indexSignature, value: signature },
        update: { value: signature },
      }),
      this.prisma.setting.upsert({
        where: { key: KEYS.needsReindex },
        create: { key: KEYS.needsReindex, value: false },
        update: { value: false },
      }),
      this.prisma.setting.upsert({
        where: { key: KEYS.lastReindexAt },
        create: { key: KEYS.lastReindexAt, value: now },
        update: { value: now },
      }),
      this.prisma.setting.upsert({
        where: { key: KEYS.embeddingDimension },
        create: { key: KEYS.embeddingDimension, value: dimension },
        update: { value: dimension },
      }),
      this.prisma.setting.deleteMany({ where: { key: KEYS.lastIndexError } }),
    ]);
  }

  async setIndexSignatureIfAbsent(signature: string): Promise<void> {
    const current = asString(await this.getSetting(KEYS.indexSignature));
    if (!current) {
      await this.setSetting(KEYS.indexSignature, signature);
      await this.setSetting(KEYS.needsReindex, false);
    }
  }

  async updateEmbeddingDimension(dimension: number): Promise<void> {
    await this.setSetting(KEYS.embeddingDimension, dimension);
  }

  async getPendingDeletes(): Promise<string[]> {
    const value = await this.getSetting(KEYS.pendingDeletes);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === 'string');
  }

  async addPendingDelete(entryId: string): Promise<void> {
    const existing = await this.getPendingDeletes();
    if (!existing.includes(entryId)) {
      await this.setSetting(KEYS.pendingDeletes, [...existing, entryId]);
    }
  }

  async removePendingDelete(entryId: string): Promise<void> {
    const existing = await this.getPendingDeletes();
    const next = existing.filter((id) => id !== entryId);
    if (next.length === 0) {
      await this.deleteSetting(KEYS.pendingDeletes);
    } else {
      await this.setSetting(KEYS.pendingDeletes, next);
    }
  }
}
