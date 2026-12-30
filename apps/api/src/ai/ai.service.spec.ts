import { describe, expect, it } from 'vitest';
import { parseClassificationJson } from './ai.service.js';

describe('parseClassificationJson', () => {
  it('parses plain JSON', () => {
    expect(parseClassificationJson('{"categoryName":"学习","tags":["Milvus"]}')).toEqual({
      categoryName: '学习',
      tags: ['Milvus'],
    });
  });

  it('parses JSON wrapped in markdown fences and extra prose', () => {
    const raw = '建议如下：\n```json\n{"categoryName":"工作","tags":[],"reason":"测试"}\n```\n以上。';
    expect(parseClassificationJson(raw)).toEqual({
      categoryName: '工作',
      tags: [],
      reason: '测试',
    });
  });

  it('returns null for malformed or non-object responses', () => {
    expect(parseClassificationJson('not json')).toBeNull();
    expect(parseClassificationJson('[1,2,3]')).toBeNull();
    expect(parseClassificationJson('```json\n{broken\n```')).toBeNull();
  });
});
