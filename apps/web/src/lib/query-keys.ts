import type { EntryListParams } from '@ai-diary/shared';

export const queryKeys = {
  entries: ['entries'] as const,
  entryList: (params: EntryListParams) => ['entries', 'list', params] as const,
  entry: (id: string) => ['entries', 'detail', id] as const,
  onThisDay: (date?: string) => ['entries', 'on-this-day', date ?? 'today'] as const,
  categories: ['categories'] as const,
  templates: ['templates'] as const,
  heatmap: (year: number) => ['stats', 'heatmap', year] as const,
  categoryStats: (from: string, to: string) => ['stats', 'categories', from, to] as const,
  stats: ['stats'] as const,
  generalSettings: ['settings', 'general'] as const,
  aiSettings: ['settings', 'ai'] as const,
  aiStatus: ['ai', 'status'] as const,
  health: ['health'] as const,
};
