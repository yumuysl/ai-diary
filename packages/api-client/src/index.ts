import axios, { AxiosError, type AxiosInstance } from 'axios';
import type {
  AiAskPayload,
  AiAssistPayload,
  AiConnectionTestResult,
  AiSettingsDto,
  AiSettingsUpdatePayload,
  AiStatusResponse,
  ApiErrorPayload,
  AskResponse,
  CategoryDto,
  CategoryStatsResponse,
  ClassificationSuggestion,
  CreateCategoryPayload,
  CreateEntryPayload,
  CreateTemplatePayload,
  EntryDto,
  EntryListParams,
  GeneralSettingsDto,
  HealthResponse,
  HeatmapResponse,
  OnThisDayResponse,
  PaginatedEntries,
  ReindexResponse,
  SuggestClassificationPayload,
  TemplateDto,
  UpdateCategoryPayload,
  UpdateEntryPayload,
  UpdateTemplatePayload,
  WritingAssistResponse,
} from '@ai-diary/shared';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiClientOptions {
  baseURL?: string;
  timeout?: number;
}

function normalizeBaseUrl(baseURL: string): string {
  return baseURL.replace(/\/+$/, '');
}

function compactParams<T extends object>(params: T): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    result[key] = typeof value === 'string' ? value.trim() : (value as number);
  }
  return result;
}

function normalizeAxiosError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) return error;
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiErrorPayload>;
    const status = axiosError.response?.status ?? 0;
    const payload = axiosError.response?.data;
    let message = '网络请求失败，请确认服务端已启动后重试';
    let code: string | undefined;
    let details: unknown;
    if (payload) {
      if (Array.isArray(payload.message)) {
        message = payload.message.join('；');
      } else if (typeof payload.message === 'string' && payload.message.length > 0) {
        message = payload.message;
      }
      code = payload.code;
      details = payload.details;
    } else if (axiosError.code === 'ECONNABORTED') {
      message = '请求超时，请稍后重试';
    } else if (axiosError.message) {
      message = axiosError.message;
    }
    return new ApiClientError(message, status, code, details);
  }
  if (error instanceof Error) return new ApiClientError(error.message, 0);
  return new ApiClientError('未知错误', 0);
}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return '未知错误';
}

export function createApiClient(options: ApiClientOptions = {}) {
  const root = normalizeBaseUrl(options.baseURL ?? '');
  const http: AxiosInstance = axios.create({
    baseURL: root,
    timeout: options.timeout ?? 60_000,
    headers: { 'Content-Type': 'application/json' },
  });

  http.interceptors.response.use(
    (response) => response,
    (error: unknown) => Promise.reject(normalizeAxiosError(error)),
  );

  async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    const response = await http.get<T>(url, { params });
    return response.data;
  }
  async function post<T>(url: string, data?: unknown): Promise<T> {
    const response = await http.post<T>(url, data);
    return response.data;
  }
  async function patch<T>(url: string, data?: unknown): Promise<T> {
    const response = await http.patch<T>(url, data);
    return response.data;
  }
  async function put<T>(url: string, data?: unknown): Promise<T> {
    const response = await http.put<T>(url, data);
    return response.data;
  }
  async function del<T>(url: string): Promise<T> {
    const response = await http.delete<T>(url);
    return response.data;
  }

  return {
    health: () => get<HealthResponse>('/health'),

    entries: {
      list: (params: EntryListParams = {}) =>
        get<PaginatedEntries>('/api/v1/entries', compactParams(params)),
      get: (id: string) => get<EntryDto>(`/api/v1/entries/${encodeURIComponent(id)}`),
      create: (payload: CreateEntryPayload) => post<EntryDto>('/api/v1/entries', payload),
      update: (id: string, payload: UpdateEntryPayload) =>
        patch<EntryDto>(`/api/v1/entries/${encodeURIComponent(id)}`, payload),
      remove: (id: string) =>
        del<{ success: boolean; id: string }>(`/api/v1/entries/${encodeURIComponent(id)}`),
      onThisDay: (date?: string) =>
        get<OnThisDayResponse>(
          '/api/v1/entries/on-this-day',
          date ? compactParams({ date }) : undefined,
        ),
    },

    categories: {
      list: () => get<CategoryDto[]>('/api/v1/categories'),
      create: (payload: CreateCategoryPayload) => post<CategoryDto>('/api/v1/categories', payload),
      update: (id: string, payload: UpdateCategoryPayload) =>
        patch<CategoryDto>(`/api/v1/categories/${encodeURIComponent(id)}`, payload),
      remove: (id: string) =>
        del<{ success: boolean; id: string; movedEntries: number }>(
          `/api/v1/categories/${encodeURIComponent(id)}`,
        ),
    },

    templates: {
      list: () => get<TemplateDto[]>('/api/v1/templates'),
      create: (payload: CreateTemplatePayload) => post<TemplateDto>('/api/v1/templates', payload),
      update: (id: string, payload: UpdateTemplatePayload) =>
        patch<TemplateDto>(`/api/v1/templates/${encodeURIComponent(id)}`, payload),
      remove: (id: string) =>
        del<{ success: boolean; id: string }>(`/api/v1/templates/${encodeURIComponent(id)}`),
    },

    stats: {
      heatmap: (year?: number) =>
        get<HeatmapResponse>('/api/v1/stats/heatmap', year ? compactParams({ year }) : undefined),
      categoryStats: (from: string, to: string) =>
        get<CategoryStatsResponse>('/api/v1/stats/categories', compactParams({ from, to })),
    },

    settings: {
      getGeneral: () => get<GeneralSettingsDto>('/api/v1/settings/general'),
      updateGeneral: (payload: { timezone: string }) =>
        patch<GeneralSettingsDto>('/api/v1/settings/general', payload),
      getAi: () => get<AiSettingsDto>('/api/v1/settings/ai'),
      updateAi: (payload: AiSettingsUpdatePayload) =>
        put<AiSettingsDto>('/api/v1/settings/ai', payload),
      testAi: () => post<AiConnectionTestResult>('/api/v1/settings/ai/test'),
    },

    ai: {
      status: () => get<AiStatusResponse>('/api/v1/ai/status'),
      assist: (payload: AiAssistPayload) => post<WritingAssistResponse>('/api/v1/ai/assist', payload),
      suggestClassification: (payload: SuggestClassificationPayload) =>
        post<ClassificationSuggestion>('/api/v1/ai/suggest-classification', payload),
      ask: (payload: AiAskPayload) => post<AskResponse>('/api/v1/ai/ask', payload),
      reindex: () => post<ReindexResponse>('/api/v1/ai/reindex'),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
