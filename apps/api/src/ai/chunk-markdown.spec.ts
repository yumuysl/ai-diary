import { describe, expect, it } from 'vitest';
import { chunkMarkdown } from './chunk-markdown.js';

describe('chunkMarkdown', () => {
  it('returns an empty array for blank input', () => {
    expect(chunkMarkdown('')).toEqual([]);
    expect(chunkMarkdown('   \n\n  ')).toEqual([]);
  });

  it('keeps short markdown in a single chunk', () => {
    const chunks = chunkMarkdown('# 标题\n\n今天学习了 Milvus 向量检索。');
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain('Milvus');
  });

  it('splits long content into chunks bounded by maxSize', () => {
    const paragraphs = Array.from({ length: 24 }, (_, index) =>
      `第 ${index + 1} 段：${'这是一段用于测试分块的日记内容。'.repeat(8)}`,
    );
    const chunks = chunkMarkdown(paragraphs.join('\n\n'));
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeGreaterThan(0);
      expect(chunk.length).toBeLessThanOrEqual(1500);
    }
    expect(chunks.join('\n')).toContain('第 24 段');
  });

  it('handles a single very long line without punctuation', () => {
    const chunks = chunkMarkdown('字'.repeat(4000));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 1500)).toBe(true);
    expect(chunks.join('')).toContain('字'.repeat(100));
  });
});
