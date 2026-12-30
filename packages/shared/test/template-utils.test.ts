import { describe, expect, it } from 'vitest';
import { renderTemplate } from '../src/template-utils';

describe('template-utils', () => {
  it('replaces all supported placeholders', () => {
    const template = '{{date}} {{year}}/{{month}}/{{day}} {{weekday}} {{time}}';
    expect(renderTemplate(template, { date: '2026-12-30', time: '09:05' })).toBe(
      '2026-12-30 2026/12/30 星期三 09:05',
    );
  });

  it('supports whitespace inside braces and keeps unknown placeholders', () => {
    const template = '{{ date }} / {{unknown}} / {{ weekday }}';
    expect(renderTemplate(template, { date: '2024-02-29', time: '23:59' })).toBe('2024-02-29 / {{unknown}} / 星期四');
  });
});
