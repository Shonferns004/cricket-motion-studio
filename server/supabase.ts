import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { StudioDB } from '../src/domain/types';

/**
 * Supabase is the primary data plane when SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are present. The service role key stays on the
 * server; the browser only receives the anon key (through
 * /api/realtime/config) so it can subscribe to INSERTs on studio_events.
 */

export const COLLECTIONS = [
  'themes',
  'versions',
  'listings',
  'reviews',
  'purchases',
  'licenses',
  'matches',
  'assets',
  'exports',
  'templates',
  'reconstructions',
  'rundowns',
  'profiles',
  'themeOwners',
  'themeMembers',
  'themeInvites',
] as const;

export type Collection = (typeof COLLECTIONS)[number];
export type StoredCollection = Collection | 'settings';

export const ALL_COLLECTIONS: StoredCollection[] = [...COLLECTIONS, 'settings'];

const RECORDS_TABLE = 'studio_records';
const EVENTS_TABLE = 'studio_events';
const SETTINGS_ID = 'workspace';
const CHUNK_SIZE = 25;

export interface SupabaseEnv {
  url: string;
  serviceKey: string;
  anonKey: string;
  configured: boolean;
  realtime: boolean;
}

export function supabaseEnv(): SupabaseEnv {
  const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  // Accept both the legacy JWT keys and the newer publishable/secret keys.
  // `||` (not `??`) so an empty placeholder in .env does not shadow the alias.
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || '');
  const anonKey = (process.env.SUPABASE_ANON_KEY?.trim() || process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '');
  return {
    url,
    serviceKey,
    anonKey,
    configured: Boolean(url && serviceKey),
    realtime: Boolean(url && anonKey),
  };
}

let admin: SupabaseClient | null = null;
let adminUrl = '';

export function supabaseConfigured(): boolean {
  return supabaseEnv().configured;
}

export function adminClient(): SupabaseClient | null {
  const env = supabaseEnv();
  if (!env.configured) return null;
  if (!admin || adminUrl !== env.url) {
    admin = createClient(env.url, env.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 5 } },
      global: { headers: { 'X-Client-Info': 'cricket-motion-studio' } },
    });
    adminUrl = env.url;
  }
  return admin;
}

/**
 * The IDs we believe exist remotely, per collection. Used to turn a full
 * in-memory snapshot into upserts plus the deletes the diff implies.
 */
const knownIds = new Map<Collection, Set<string>>();

export interface StoreStatus {
  driver: 'supabase' | 'local-json';
  target: string;
  realtime: boolean;
  table: string;
  channel: string;
}

export function supabaseStatus(): StoreStatus {
  const env = supabaseEnv();
  return {
    driver: env.configured ? 'supabase' : 'local-json',
    target: env.url ? `${env.url} · ${RECORDS_TABLE}` : '',
    realtime: env.realtime,
    table: EVENTS_TABLE,
    channel: 'cms-studio',
  };
}

function emptyDB(): StudioDB {
  return {
    themes: [],
    versions: [],
    listings: [],
    reviews: [],
    purchases: [],
    licenses: [],
    matches: [],
    assets: [],
    exports: [],
    templates: [],
    reconstructions: [],
    rundowns: [],
    profiles: [],
    themeOwners: [],
    themeMembers: [],
    themeInvites: [],
    settings: {},
  };
}

export async function loadSnapshot(): Promise<StudioDB | null> {
  const client = adminClient();
  if (!client) return null;

  const rows: Array<{ collection: string; id: string; data: Record<string, unknown> }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from(RECORDS_TABLE)
      .select('collection,id,data')
      .order('collection', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`Supabase read failed: ${error.message}`);
    rows.push(...((data ?? []) as typeof rows));
    if (!data || data.length < 1000) break;
  }

  if (rows.length === 0) return null;

  const db = emptyDB();
  knownIds.clear();
  for (const collection of COLLECTIONS) knownIds.set(collection, new Set());

  for (const row of rows) {
    if (row.collection === 'settings' && row.id === SETTINGS_ID) {
      db.settings = (row.data ?? {}) as Record<string, unknown>;
      continue;
    }
    if ((COLLECTIONS as readonly string[]).includes(row.collection)) {
      const collection = row.collection as Collection;
      (db[collection] as unknown[]).push(row.data);
      knownIds.get(collection)?.add(row.id);
    }
  }
  return db;
}

function chunk<T>(items: T[], size: number): T[][] {
  const output: T[][] = [];
  for (let index = 0; index < items.length; index += size) output.push(items.slice(index, index + size));
  return output;
}

/**
 * PostgREST/Kong reject very large request bodies, and a theme is a multi-
 * megabyte document, so batch by serialized bytes as well as row count.
 */
function chunkRows<T extends { data: unknown }>(rows: T[], maxRows: number, maxBytes = 4_000_000): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const row of rows) {
    const size = JSON.stringify(row.data).length;
    if (current.length > 0 && (current.length >= maxRows || bytes + size > maxBytes)) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += size;
  }
  if (current.length) batches.push(current);
  return batches;
}

export async function saveCollections(db: StudioDB, dirty: Iterable<StoredCollection>): Promise<void> {
  const client = adminClient();
  if (!client) throw new Error('Supabase is not configured');

  const now = new Date().toISOString();

  for (const collection of dirty) {
    if (collection === 'settings') {
      const { error } = await client.from(RECORDS_TABLE).upsert(
        { collection, id: SETTINGS_ID, data: db.settings, updated_at: now },
        { onConflict: 'collection,id' },
      );
      if (error) throw new Error(`Supabase settings write failed: ${error.message}`);
      continue;
    }

    const items = (db[collection] ?? []) as Array<{ id: string }>;
    const rows = items.map((item) => ({
      collection,
      id: String(item.id),
      data: item,
      updated_at: now,
    }));

    for (const batch of chunkRows(rows, CHUNK_SIZE)) {
      const { error } = await client.from(RECORDS_TABLE).upsert(batch, { onConflict: 'collection,id' });
      if (error) throw new Error(`Supabase ${collection} write failed: ${error.message}`);
    }

    const nextIds = new Set(rows.map((row) => row.id));
    const stale = [...(knownIds.get(collection) ?? [])].filter((id) => !nextIds.has(id));
    for (const batch of chunk(stale, 100)) {
      const { error } = await client.from(RECORDS_TABLE).delete().eq('collection', collection).in('id', batch);
      if (error) throw new Error(`Supabase ${collection} delete failed: ${error.message}`);
    }
    knownIds.set(collection, nextIds);
  }
}

export async function resetRemoteStore(): Promise<void> {
  const client = adminClient();
  if (!client) return;
  const { error } = await client.from(RECORDS_TABLE).delete().in('collection', ALL_COLLECTIONS);
  if (error) throw new Error(`Supabase reset failed: ${error.message}`);
  const events = await client.from(EVENTS_TABLE).delete().gte('created_at', '1970-01-01T00:00:00.000Z');
  if (events.error) console.error('[supabase] event cleanup failed:', events.error.message);
  knownIds.clear();
}

/** Insert a realtime event. Failures are logged, never thrown into a route. */
export async function publishEvent(topic: string, payload: unknown): Promise<void> {
  const client = adminClient();
  if (!client) return;
  try {
    const { error } = await client.from(EVENTS_TABLE).insert({ topic, payload });
    if (error) console.error(`[supabase] ${topic} publish failed: ${error.message}`);
  } catch (err) {
    console.error(`[supabase] ${topic} publish failed:`, err instanceof Error ? err.message : err);
  }
}

export function publish(topic: string, payload: unknown): void {
  void publishEvent(topic, payload);
}

export async function pruneEvents(): Promise<void> {
  const client = adminClient();
  if (!client) return;
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { error } = await client.from(EVENTS_TABLE).delete().lt('created_at', cutoff);
  if (error) console.error('[supabase] event prune failed:', error.message);
}

export async function ping(): Promise<{ ok: boolean; detail: string }> {
  const client = adminClient();
  if (!client) return { ok: false, detail: 'SUPABASE_URL and a service role/secret key are not set.' };
  // A real GET, not HEAD: PostgREST answers HEAD even for a missing table.
  const { error } = await client.from(RECORDS_TABLE).select('collection').limit(1);
  return error ? { ok: false, detail: error.message } : { ok: true, detail: 'studio_records reachable' };
}
