import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeState {
  theme: ThemeMode;
  reduceMotion: boolean;
  setTheme: (theme: ThemeMode) => void;
  setReduceMotion: (reduceMotion: boolean) => void;
}

export function resolveTheme(theme: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (theme === 'system') return systemPrefersDark ? 'dark' : 'light';
  return theme;
}

export function applyThemeToDocument(
  theme: ThemeMode,
  reduceMotion: boolean,
  systemPrefersDark: boolean,
): ResolvedTheme {
  const resolved = resolveTheme(theme, systemPrefersDark);
  document.documentElement.dataset.theme = resolved;
  if (reduceMotion) {
    document.documentElement.dataset.reduceMotion = 'true';
  } else {
    delete document.documentElement.dataset.reduceMotion;
  }
  return resolved;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'dark',
      reduceMotion: false,
      setTheme: (theme) => set({ theme }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
    }),
    {
      name: 'ai-diary-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ theme: state.theme, reduceMotion: state.reduceMotion }),
    },
  ),
);
