import { describe, expect, it } from 'vitest';
import { sanitizeCollectionName } from './milvus.service.js';

describe('sanitizeCollectionName', () => {
  it('converts hyphenated logical name to a valid Milvus collection name', () => {
    expect(sanitizeCollectionName('ai-diary')).toBe('ai_diary');
    expect(sanitizeCollectionName('ai diary 2026')).toBe('ai_diary_2026');
  });

  it('prefixes names that start with a digit and falls back for empty values', () => {
    expect(sanitizeCollectionName('2026-diary')).toBe('_2026_diary');
    expect(sanitizeCollectionName('---')).toBe('ai_diary');
    expect(sanitizeCollectionName('')).toBe('ai_diary');
  });
});
