import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface EntryDraft {
  title: string;
  content: string;
  entryDate: string;
  categoryId: string;
  tags: string[];
  updatedAt: number;
}

export type EntryDraftInput = Omit<EntryDraft, 'updatedAt'>;

export interface DraftState {
  drafts: Record<string, EntryDraft>;
  saveDraft: (key: string, draft: EntryDraftInput) => void;
  clearDraft: (key: string) => void;
}

export const useDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      drafts: {},
      saveDraft: (key, draft) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [key]: { ...draft, updatedAt: Date.now() },
          },
        })),
      clearDraft: (key) =>
        set((state) => {
          if (!(key in state.drafts)) return state;
          const next = { ...state.drafts };
          delete next[key];
          return { drafts: next };
        }),
    }),
    {
      name: 'ai-diary-drafts',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ drafts: state.drafts }),
    },
  ),
);

export function isDraftDifferent(
  draft: EntryDraft | undefined,
  current: EntryDraftInput,
): boolean {
  if (!draft) return false;
  return (
    draft.title !== current.title ||
    draft.content !== current.content ||
    draft.entryDate !== current.entryDate ||
    draft.categoryId !== current.categoryId ||
    draft.tags.join('\u0000') !== current.tags.join('\u0000')
  );
}
