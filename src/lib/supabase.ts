import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Browser-side Supabase bootstrap. The server exposes the project URL and the
 * public anon key through /api/realtime/config, so the SPA does not need
 * VITE_* variables and the service role key never reaches the bundle.
 */

export interface RealtimeConfig {
  enabled: boolean;
  url: string | null;
  anonKey: string | null;
  table: string;
  channel: string;
  fallback: string;
  reason?: string;
}

const OFF: RealtimeConfig = {
  enabled: false,
  url: null,
  anonKey: null,
  table: 'studio_events',
  channel: 'cms-studio',
  fallback: 'socket.io',
  reason: 'Studio API unreachable',
};

let configPromise: Promise<RealtimeConfig> | null = null;
let client: SupabaseClient | null = null;
let clientKey = '';

export function loadRealtimeConfig(): Promise<RealtimeConfig> {
  if (!configPromise) {
    configPromise = fetch('/api/realtime/config')
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        const data = (payload?.data ?? payload) as Partial<RealtimeConfig> | null;
        if (!data || typeof data.enabled !== 'boolean') return OFF;
        return {
          enabled: Boolean(data.enabled),
          url: data.url ?? null,
          anonKey: data.anonKey ?? null,
          table: data.table ?? 'studio_events',
          channel: data.channel ?? 'cms-studio',
          fallback: data.fallback ?? 'socket.io',
          reason: data.reason,
        };
      })
      .catch(() => OFF);
  }
  return configPromise;
}

export function resetRealtimeConfig(): void {
  configPromise = null;
}

export async function getSupabase(): Promise<SupabaseClient | null> {
  const config = await loadRealtimeConfig();
  if (!config.enabled || !config.url || !config.anonKey) return null;
  const key = `${config.url}|${config.anonKey.slice(-12)}`;
  if (!client || clientKey !== key) {
    client = createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 20 } },
      global: { headers: { 'X-Client-Info': 'cricket-motion-studio-web' } },
    });
    clientKey = key;
  }
  return client;
}
