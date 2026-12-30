export type EmbeddingMode = 'reuse' | 'custom';
export type AiAction = 'polish' | 'continue' | 'summarize';
export type IndexStateValue = 'pending' | 'indexed' | 'failed' | 'skipped';

export interface CategoryDto {
  id: string;
  name: string;
  color: string;
  isSystem: boolean;
  sortOrder: number;
  entryCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EntryDto {
  id: string;
  title: string | null;
  content: string;
  entryDate: string;
  categoryId: string;
  category: CategoryDto;
  tags: string[];
  wordCount: number;
  createdAt: string;
  updatedAt: string;
  indexState: IndexStateValue;
}

export interface PaginatedEntries {
  items: EntryDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OnThisDayResponse {
  sourceDate: string;
  targetDate: string;
  fallback: boolean;
  entries: EntryDto[];
}

export interface TemplateDto {
  id: string;
  name: string;
  description: string | null;
  content: string;
  defaultCategoryId: string | null;
  isBuiltin: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface HeatmapDay {
  date: string;
  count: number;
}

export interface HeatmapResponse {
  year: number;
  totalEntries: number;
  activeDays: number;
  longestStreak: number;
  days: HeatmapDay[];
}

export interface CategoryStatItem {
  categoryId: string;
  name: string;
  color: string;
  count: number;
  percentage: number;
}

export interface CategoryStatsResponse {
  from: string;
  to: string;
  total: number;
  items: CategoryStatItem[];
}

export interface GeneralSettingsDto {
  timezone: string;
}

export interface AiChatSettingsDto {
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
}

export interface AiEmbeddingSettingsDto {
  mode: EmbeddingMode;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
}

export interface AiSettingsDto {
  chat: AiChatSettingsDto;
  embedding: AiEmbeddingSettingsDto;
}

export interface AiConnectionTestResult {
  chat: { ok: boolean; message: string; latencyMs: number | null };
  embedding: { ok: boolean; message: string; latencyMs: number | null } | null;
}

export interface IndexCounts {
  indexed: number;
  pending: number;
  failed: number;
  skipped: number;
  total: number;
}

export interface MilvusStatusDto {
  connected: boolean;
  collection: string;
  collectionExists: boolean;
  dimension: number | null;
  detail: string | null;
}

export interface AiStatusResponse {
  chatConfigured: boolean;
  embeddingConfigured: boolean;
  semanticReady: boolean;
  needsReindex: boolean;
  reindexing: boolean;
  milvus: MilvusStatusDto;
  index: IndexCounts;
  embeddingDimension: number | null;
  lastReindexAt: string | null;
  lastReindexError?: string | null;
  pendingDeletes: number;
  settings: AiSettingsDto;
}

export interface WritingAssistResponse {
  action: AiAction;
  result: string;
}

export interface ClassificationSuggestion {
  categoryId: string;
  categoryName: string;
  tags: string[];
  reason: string;
}

export interface AskSource {
  entryId: string;
  title: string | null;
  entryDate: string;
  excerpt: string;
  score: number;
}

export interface AskResponse {
  answer: string;
  sources: AskSource[];
  grounded: boolean;
}

export interface ReindexResponse {
  accepted: boolean;
  message: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  services: {
    database: { status: 'up' | 'down'; latencyMs: number | null; detail?: string };
    milvus: { status: 'up' | 'down'; latencyMs: number | null; detail?: string };
  };
}

export interface ApiErrorPayload {
  statusCode: number;
  code?: string;
  message: string | string[];
  error?: string;
  details?: unknown;
}

/* ---------------- 请求参数类型（Web / App 共用） ---------------- */

export interface CreateEntryPayload {
  title?: string | null;
  content: string;
  entryDate: string;
  categoryId?: string;
  tags?: string[];
}

export interface UpdateEntryPayload {
  title?: string | null;
  content?: string;
  entryDate?: string;
  categoryId?: string;
  tags?: string[];
}

export interface EntryListParams {
  from?: string;
  to?: string;
  categoryId?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateCategoryPayload {
  name: string;
  color: string;
  sortOrder?: number;
}

export interface UpdateCategoryPayload {
  name?: string;
  color?: string;
  sortOrder?: number;
}

export interface CreateTemplatePayload {
  name: string;
  description?: string | null;
  content: string;
  defaultCategoryId?: string | null;
  sortOrder?: number;
}

export interface UpdateTemplatePayload {
  name?: string;
  description?: string | null;
  content?: string;
  defaultCategoryId?: string | null;
  sortOrder?: number;
}

export interface AiSettingsUpdatePayload {
  chatBaseUrl?: string;
  chatModel?: string | null;
  chatApiKey?: string | null;
  clearChatApiKey?: boolean;
  embeddingMode?: EmbeddingMode;
  embeddingBaseUrl?: string | null;
  embeddingModel?: string | null;
  embeddingApiKey?: string | null;
  clearEmbeddingApiKey?: boolean;
}

export interface AiAssistPayload {
  action: AiAction;
  title?: string | null;
  content: string;
}

export interface SuggestClassificationPayload {
  title?: string | null;
  content: string;
}

export interface AiAskPayload {
  question: string;
  from?: string;
  to?: string;
}
