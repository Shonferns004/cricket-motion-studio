import { Pool } from 'pg';
import type { StudioDB } from '../src/domain/types';
import { ALL_COLLECTIONS, COLLECTIONS, type Collection, type StoredCollection } from './supabase';

/**
 * Direct PostgreSQL storage. Used when DATABASE_URL is set and no Supabase
 * project is configured. It mirrors the Supabase document store exactly:
 *
 *   studio_records  one row per entity (collection, id, data jsonb)
 *   studio_events   append-only broadcast log (pruned to 15 minutes)
 *
 * Schema: server/sql/postgres.sql. Realtime stays on the built-in Socket.IO
 * transport because there is no Supabase Realtime in front of this database.
 */

const RECORDS_TABLE = 'studio_records';
const EVENTS_TABLE = 'studio_events';
const SETTINGS_ID = 'workspace';
const UPSERT_BATCH = 200;

export interface PostgresEnv {
  url: string;
  configured: boolean;
}

export function postgresEnv(): PostgresEnv {
  const url = (process.env.DATABASE_URL ?? '').trim();
  return { url, configured: Boolean(url) };
}

/** Host/database label with credentials stripped, safe for logs and the API. */
export function postgresTarget(): string {
  const { url } = postgresEnv();
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  } catch {
    return 'DATABASE_URL';
  }
}

let pool: Pool | null = null;
let poolUrl = '';

function adminPool(): Pool | null {
  const env = postgresEnv();
  if (!env.configured) return null;
  if (!pool || poolUrl !== env.url) {
    pool = new Pool({
      connectionString: env.url,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', (err) => console.error('[postgres] idle client error:', err.message));
    poolUrl = env.url;
  }
  return pool;
}

/** The IDs we believe exist remotely, per collection, for diffed deletes. */
const knownIds = new Map<Collection, Set<string>>();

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

function chunk<T>(items: T[], size: number): T[][] {
  const output: T[][] = [];
  for (let index = 0; index < items.length; index += size) output.push(items.slice(index, index + size));
  return output;
}

export async function loadSnapshot(): Promise<StudioDB | null> {
  const client = adminPool();
  if (!client) return null;

  const { rows } = await client.query<{ collection: string; id: string; data: Record<string, unknown> }>(
    `select collection, id, data from public.${RECORDS_TABLE} order by collection asc, id asc`,
  );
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

export async function saveCollections(db: StudioDB, dirty: Iterable<StoredCollection>): Promise<void> {
  const client = adminPool();
  if (!client) throw new Error('DATABASE_URL is not configured');

  const now = new Date().toISOString();
  const conn = await client.connect();
  const pendingKnown: Array<[Collection, Set<string>]> = [];

  try {
    await conn.query('begin');

    for (const collection of dirty) {
      if (collection === 'settings') {
        await conn.query(
          `insert into public.${RECORDS_TABLE} (collection, id, data, updated_at)
           values ($1, $2, $3::jsonb, $4)
           on conflict (collection, id) do update
             set data = excluded.data, updated_at = excluded.updated_at`,
          [collection, SETTINGS_ID, JSON.stringify(db.settings ?? {}), now],
        );
        continue;
      }

      const items = (db[collection] ?? []) as Array<{ id: string }>;
      const rows = items.map((item) => ({ id: String(item.id), data: item }));

      for (const batch of chunk(rows, UPSERT_BATCH)) {
        const values: unknown[] = [];
        const placeholders: string[] = [];
        batch.forEach((row, index) => {
          const base = index * 4;
          placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}::jsonb, $${base + 4})`);
          values.push(collection, row.id, JSON.stringify(row.data), now);
        });
        await conn.query(
          `insert into public.${RECORDS_TABLE} (collection, id, data, updated_at)
           values ${placeholders.join(', ')}
           on conflict (collection, id) do update
             set data = excluded.data, updated_at = excluded.updated_at`,
          values,
        );
      }

      const nextIds = new Set(rows.map((row) => row.id));
      const stale = [...(knownIds.get(collection) ?? [])].filter((id) => !nextIds.has(id));
      for (const batch of chunk(stale, 500)) {
        await conn.query(
          `delete from public.${RECORDS_TABLE} where collection = $1 and id = any($2::text[])`,
          [collection, batch],
        );
      }
      pendingKnown.push([collection, nextIds]);
    }

    await conn.query('commit');
    for (const [collection, ids] of pendingKnown) knownIds.set(collection, ids);
  } catch (err) {
    await conn.query('rollback').catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

export async function resetRemoteStore(): Promise<void> {
  const client = adminPool();
  if (!client) return;
  try {
    await client.query(`delete from public.${RECORDS_TABLE} where collection = any($1::text[])`, [ALL_COLLECTIONS]);
    await client.query(`delete from public.${EVENTS_TABLE}`);
  } catch (err) {
    console.error('[postgres] reset failed:', err instanceof Error ? err.message : err);
    throw err;
  }
  knownIds.clear();
}

/** Insert a realtime event. Failures are logged, never thrown into a route. */
export async function publishEvent(topic: string, payload: unknown): Promise<void> {
  const client = adminPool();
  if (!client) return;
  try {
    await client.query(
      `insert into public.${EVENTS_TABLE} (topic, payload) values ($1, $2::jsonb)`,
      [topic, JSON.stringify(payload ?? {})],
    );
  } catch (err) {
    console.error(`[postgres] ${topic} publish failed:`, err instanceof Error ? err.message : err);
  }
}

export async function pruneEvents(): Promise<void> {
  const client = adminPool();
  if (!client) return;
  try {
    await client.query(`delete from public.${EVENTS_TABLE} where created_at < now() - interval '15 minutes'`);
  } catch (err) {
    console.error('[postgres] event prune failed:', err instanceof Error ? err.message : err);
  }
}

export async function ping(): Promise<{ ok: boolean; detail: string }> {
  const client = adminPool();
  if (!client) return { ok: false, detail: 'DATABASE_URL is not set.' };
  try {
    await client.query(`select 1 from public.${RECORDS_TABLE} limit 1`);
    return { ok: true, detail: 'studio_records reachable' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: message };
  }
}
