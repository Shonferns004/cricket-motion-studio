import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type BootstrapData } from '@/lib/api';
import type { Theme } from '@/domain/types';

export function useBootstrap() {
  return useQuery({
    queryKey: ['bootstrap'],
    queryFn: api.bootstrap,
    staleTime: 30_000,
    retry: 1,
  });
}

export function useStats() {
  return useQuery({
    queryKey: ['stats'],
    queryFn: api.stats,
    staleTime: 15_000,
    retry: 1,
  });
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['bootstrap'] });
    qc.invalidateQueries({ queryKey: ['stats'] });
  };
}

export function useTheme(themeId?: string): Theme | undefined {
  const { data } = useBootstrap();
  if (!themeId) return data?.themes[0];
  return data?.themes.find((t) => t.id === themeId || t.slug === themeId) ?? data?.themes[0];
}

export function findTheme(data: BootstrapData | undefined, ref?: string): Theme | undefined {
  if (!data) return undefined;
  if (!ref) return data.themes[0];
  return data.themes.find((t) => t.id === ref || t.slug === ref) ?? data.themes[0];
}

export const studioThemeKey = 'cms:last-theme';

export function rememberTheme(themeId: string) {
  try {
    localStorage.setItem(studioThemeKey, themeId);
  } catch {
    /* noop */
  }
}

export function lastThemeId(): string | undefined {
  try {
    return localStorage.getItem(studioThemeKey) ?? undefined;
  } catch {
    return undefined;
  }
}
