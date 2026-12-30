import type { StudioDB } from '../src/domain/types';
import * as supabase from './supabase';
import * as postgres from './postgres';

/**
 * Storage facade. Picks the remote document store once, at boot:
 *
 *   Supabase configured (SUPABASE_URL + service key)  -> Supabase
 *   DATABASE_URL set                                  -> direct PostgreSQL
 *   neither                                           -> local JSON file only
 *
 * Both remote backends expose the same four operations, so store.ts and the
 * API routes never need to know which one is active. Realtime fan-out stays on
 * Socket.IO for direct PostgreSQL; Supabase additionally mirrors events to
 * studio_events for browser Realtime.
 */

export { ALL_COLLECTIONS, COLLECTIONS, type Collection, type StoredCollection } from './supabase';

export type StorageDriver = 'supabase' | 'postgres' | 'local-json';

export function storageDriver(): StorageDriver {
  if (supabase.supabaseConfigured()) return 'supabase';
  if (postgres.postgresEnv().configured) return 'postgres';
  return 'local-json';
}

export function remoteConfigured(): boolean {
  return storageDriver() !== 'local-json';
}

export interface StorageStatus {
  driver: StorageDriver;
  target: string;
  realtime: boolean;
  table: string;
  channel: string;
}

export function storageStatus(): StorageStatus {
  const driver = storageDriver();
  if (driver === 'supabase') return { ...supabase.supabaseStatus(), driver };
  if (driver === 'postgres') {
    return {
      driver,
      target: postgres.postgresTarget(),
      realtime: false,
      table: 'studio_events',
      channel: 'cms-studio',
    };
  }
  return { driver, target: '', realtime: false, table: 'studio_events', channel: 'cms-studio' };
}

export async function loadSnapshot(): Promise<StudioDB | null> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.loadSnapshot();
  if (driver === 'postgres') return postgres.loadSnapshot();
  return null;
}

export async function saveCollections(db: StudioDB, dirty: Iterable<supabase.StoredCollection>): Promise<void> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.saveCollections(db, dirty);
  if (driver === 'postgres') return postgres.saveCollections(db, dirty);
  throw new Error('No remote database is configured');
}

export async function resetRemoteStore(): Promise<void> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.resetRemoteStore();
  if (driver === 'postgres') return postgres.resetRemoteStore();
}

export async function publishEvent(topic: string, payload: unknown): Promise<void> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.publishEvent(topic, payload);
  if (driver === 'postgres') return postgres.publishEvent(topic, payload);
}

export function publish(topic: string, payload: unknown): void {
  void publishEvent(topic, payload);
}

export async function pruneEvents(): Promise<void> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.pruneEvents();
  if (driver === 'postgres') return postgres.pruneEvents();
}

export async function ping(): Promise<{ ok: boolean; detail: string }> {
  const driver = storageDriver();
  if (driver === 'supabase') return supabase.ping();
  if (driver === 'postgres') return postgres.ping();
  return { ok: false, detail: 'No database is configured. Set DATABASE_URL or the SUPABASE_* variables.' };
}
