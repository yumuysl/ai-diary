import { describe, expect, it } from 'vitest';
import { getHeatmapLevel } from '../src/constants';
import { computeWordCount, getMarkdownExcerpt, markdownToPlainText } from '../src/markdown-utils';
import { parseDateString, getWeekdayIndex } from '../src/date-utils';

describe('markdown-utils', () => {
  it('strips common markdown syntax for excerpts', () => {
    const markdown = '# 标题\n\n**今天** 学了 [TypeScript](https://example.com)，还写了 `代码`。\n\n- [x] 完成复盘\n';
    const plain = markdownToPlainText(markdown);
    expect(plain).toContain('标题');
    expect(plain).toContain('今天 学了 TypeScript');
    expect(plain).toContain('完成复盘');
    expect(plain).not.toContain('**');
    expect(plain).not.toContain('](https://');
    expect(plain).not.toContain('- [x]');
  });

  it('counts non-whitespace characters after removing markdown tokens', () => {
    expect(computeWordCount('**你好** 世界')).toBe(4);
    expect(computeWordCount('  \n  ')).toBe(0);
    expect(computeWordCount('hello world')).toBe(10);
  });

  it('truncates excerpts by unicode characters', () => {
    expect(getMarkdownExcerpt('一二三四五六七八九十', 5)).toBe('一二三四五…');
    expect(getMarkdownExcerpt('短文本', 10)).toBe('短文本');
  });
});

describe('misc shared helpers', () => {
  it('maps heatmap levels per specification', () => {
    expect(getHeatmapLevel(0)).toBe(0);
    expect(getHeatmapLevel(1)).toBe(1);
    expect(getHeatmapLevel(2)).toBe(2);
    expect(getHeatmapLevel(3)).toBe(3);
    expect(getHeatmapLevel(4)).toBe(3);
    expect(getHeatmapLevel(5)).toBe(4);
    expect(getHeatmapLevel(12)).toBe(4);
  });

  it('parses dates and weekday indexes consistently', () => {
    expect(parseDateString('2026-12-30')).toEqual({ year: 2026, month: 12, day: 30 });
    expect(getWeekdayIndex('2025-12-30')).toBe(1);
  });
});
