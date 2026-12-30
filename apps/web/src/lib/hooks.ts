import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { getDateInTimeZone } from '@ai-diary/shared';
import { useThemeStore, resolveTheme, type ResolvedTheme } from '../stores/theme-store';
import { api } from './api';
import { getBrowserTimeZone } from './format';
import { queryKeys } from './query-keys';

export function useGeneralSettings() {
  return useQuery({
    queryKey: queryKeys.generalSettings,
    queryFn: () => api.settings.getGeneral(),
    staleTime: 60_000,
  });
}

export function useToday(): string {
  const { data } = useGeneralSettings();
  const timezone = data?.timezone ?? getBrowserTimeZone();
  return useMemo(() => getDateInTimeZone(new Date(), timezone), [timezone]);
}

export function useTimeZone(): string {
  const { data } = useGeneralSettings();
  return data?.timezone ?? getBrowserTimeZone();
}

export function useSystemPrefersDark(): boolean {
  const [prefersDark, setPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => setPrefersDark(media.matches);
    handler();
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, []);

  return prefersDark;
}

export function useResolvedTheme(): ResolvedTheme {
  const theme = useThemeStore((state) => state.theme);
  const systemPrefersDark = useSystemPrefersDark();
  return resolveTheme(theme, systemPrefersDark);
}
