import type { Category, Entry, EntryIndexState, Prisma } from '@prisma/client';
import { utcDateToDateString, type EntryDto, type IndexStateValue } from '@ai-diary/shared';
import { toCategoryDto } from '../categories/category.mapper.js';

export type EntryWithRelations = Entry & {
  category: Category;
  indexState: EntryIndexState | null;
};

export function parseStoredTags(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function toEntryDto(entry: EntryWithRelations): EntryDto {
  const state = entry.indexState?.state;
  const indexState: IndexStateValue =
    state === 'indexed' || state === 'failed' || state === 'skipped' || state === 'pending'
      ? state
      : 'pending';

  return {
    id: entry.id,
    title: entry.title,
    content: entry.content,
    entryDate: utcDateToDateString(entry.entryDate),
    categoryId: entry.categoryId,
    category: toCategoryDto(entry.category),
    tags: parseStoredTags(entry.tags),
    wordCount: entry.wordCount,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    indexState,
  };
}
