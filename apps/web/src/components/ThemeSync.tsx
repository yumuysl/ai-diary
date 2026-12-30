import { useEffect } from 'react';
import { applyThemeToDocument, useThemeStore } from '../stores/theme-store';

export function ThemeSync() {
  const theme = useThemeStore((state) => state.theme);
  const reduceMotion = useThemeStore((state) => state.reduceMotion);

  useEffect(() => {
    const media =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const apply = () => applyThemeToDocument(theme, reduceMotion, media?.matches ?? false);
    apply();
    if (theme === 'system' && media) {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme, reduceMotion]);

  return null;
}
