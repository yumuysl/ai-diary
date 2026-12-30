import { beforeEach, describe, expect, it } from 'vitest';
import { isDraftDifferent, useDraftStore, type EntryDraftInput } from './draft-store';

const baseDraft: EntryDraftInput = {
  title: '草稿标题',
  content: '草稿正文',
  entryDate: '2026-12-30',
  categoryId: 'category-1',
  tags: ['草稿'],
};

describe('draft-store', () => {
  beforeEach(() => {
    localStorage.clear();
    useDraftStore.setState({ drafts: {} });
  });

  it('saves, updates and clears drafts by key', () => {
    useDraftStore.getState().saveDraft('new', baseDraft);
    const saved = useDraftStore.getState().drafts.new;
    expect(saved.title).toBe('草稿标题');
    expect(saved.updatedAt).toBeTypeOf('number');

    useDraftStore.getState().saveDraft('edit:123', { ...baseDraft, title: '编辑草稿' });
    expect(Object.keys(useDraftStore.getState().drafts)).toEqual(['new', 'edit:123']);
    expect(useDraftStore.getState().drafts['edit:123'].title).toBe('编辑草稿');

    useDraftStore.getState().clearDraft('new');
    expect(useDraftStore.getState().drafts.new).toBeUndefined();
    expect(useDraftStore.getState().drafts['edit:123']).toBeDefined();

    expect(localStorage.getItem('ai-diary-drafts')).toContain('edit:123');
  });

  it('detects whether a stored draft differs from current form values', () => {
    const stored = { ...baseDraft, updatedAt: 123 };
    expect(isDraftDifferent(stored, { ...baseDraft })).toBe(false);
    expect(isDraftDifferent(stored, { ...baseDraft, content: '不同正文' })).toBe(true);
    expect(isDraftDifferent(stored, { ...baseDraft, tags: ['草稿', '新增'] })).toBe(true);
    expect(isDraftDifferent(undefined, baseDraft)).toBe(false);
  });
});
