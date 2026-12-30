import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StudioDB } from '../src/domain/types';
import { seedDB } from './seed';
import {
  ALL_COLLECTIONS,
  loadSnapshot,
  remoteConfigured,
  resetRemoteStore,
  saveCollections,
  storageDriver as configuredStorageDriver,
  storageStatus,
  type Collection,
  type StoredCollection,
} from './storage';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/**
 * Hosted deployments mount a persistent volume (Render disk, Fly volume, Docker
 * volume) and point STUDIO_DATA_DIR at it. Without it, data lives next to the
 * server for local development.
 *
 * Supabase, when configured, is the primary store. The JSON file is kept as a
 * crash-safe local mirror so the studio still boots if the database is down.
 */
const DATA_DIR = process.env.STUDIO_DATA_DIR
  ? path.resolve(process.env.STUDIO_DATA_DIR)
  : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'studio.json');

let db: StudioDB | null = null;
let writing = false;
let pending = false;

let remoteReady = false;
let remoteTimer: ReturnType<typeof setTimeout> | null = null;
let remoteWriting = false;
let remotePending = false;
let lastSerialized: Partial<Record<StoredCollection, string>> = {};

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalize(database: StudioDB): StudioDB {
  if (!database.versions) database.versions = [];
  if (!database.assets) database.assets = [];
  if (!database.exports) database.exports = [];
  if (!database.templates) database.templates = [];
  if (!database.reconstructions) database.reconstructions = [];
  if (!database.rundowns) database.rundowns = [];
  if (!database.profiles) database.profiles = [];
  if (!database.themeOwners) database.themeOwners = [];
  if (!database.themeMembers) database.themeMembers = [];
  if (!database.themeInvites) database.themeInvites = [];
  if (!database.settings) database.settings = {};
  return database;
}

function readCache(): StudioDB | null {
  ensureDir();
  if (!fs.existsSync(DATA_FILE)) return null;
  try {
    return normalize(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as StudioDB);
  } catch (err) {
    console.error('[store] Failed to read studio.json, reseeding:', err);
    return null;
  }
}

function serialize(dbValue: StudioDB, collection: StoredCollection): string {
  return JSON.stringify(collection === 'settings' ? dbValue.settings : (dbValue[collection] as unknown[]));
}

function rememberSerialized(dbValue: StudioDB, collections: Iterable<StoredCollection>) {
  for (const collection of collections) lastSerialized[collection] = serialize(dbValue, collection);
}

function dirtyCollections(dbValue: StudioDB): Set<StoredCollection> {
  const dirty = new Set<StoredCollection>();
  for (const collection of ALL_COLLECTIONS) {
    if (serialize(dbValue, collection) !== lastSerialized[collection]) dirty.add(collection);
  }
  return dirty;
}

export function getDB(): StudioDB {
  if (db) return db;
  const cached = readCache();
  if (cached) {
    db = cached;
    return db;
  }
  db = seedDB();
  persist();
  return db;
}

/**
 * Boot the data plane. With Supabase configured this hydrates the workspace
 * from the database, seeds it on first run, and then mirrors the local file.
 * If the database is unreachable the studio keeps working on the JSON store.
 */
const DRIVER_LABEL: Record<string, string> = {
  supabase: 'Supabase',
  postgres: 'PostgreSQL',
  'local-json': 'local JSON',
};

export async function initStore(): Promise<StudioDB> {
  if (!remoteConfigured()) {
    return getDB();
  }

  const status = storageStatus();
  try {
    const snapshot = await loadSnapshot();
    if (snapshot) {
      db = normalize(snapshot);
      remoteReady = true;
      console.log(`[store] Hydrated workspace from ${DRIVER_LABEL[status.driver] ?? status.driver} (${status.target})`);
    } else {
      db = seedDB();
      remoteReady = true;
      console.log(`[store] ${DRIVER_LABEL[status.driver] ?? status.driver} workspace is empty — seeding starter themes and matches`);
      await saveCollections(db, ALL_COLLECTIONS);
    }
    rememberSerialized(db, ALL_COLLECTIONS);
    persist();
  } catch (err) {
    console.error(
      `[store] ${DRIVER_LABEL[status.driver] ?? status.driver} unavailable, falling back to local JSON:`,
      err instanceof Error ? err.message : err,
    );
    remoteReady = false;
    db = null;
    return getDB();
  }
  return db;
}

export function persist(): void {
  if (!db) return;
  if (writing) {
    pending = true;
  } else {
    writing = true;
    ensureDir();
    const payload = JSON.stringify(db, null, 2);
    fs.writeFile(DATA_FILE, payload, 'utf8', (err) => {
      writing = false;
      if (err) console.error('[store] write failed', err);
      if (pending) {
        pending = false;
        persist();
      }
    });
  }
  scheduleRemote();
}

function scheduleRemote(delay = 150): void {
  if (!remoteReady || remoteTimer) return;
  remoteTimer = setTimeout(() => {
    remoteTimer = null;
    void pushRemote();
  }, delay);
}

async function pushRemote(): Promise<void> {
  if (!remoteReady || !db) return;
  if (remoteWriting) {
    remotePending = true;
    return;
  }

  const dirty = dirtyCollections(db);
  if (dirty.size === 0) return;

  remoteWriting = true;
  const snapshot = db;
  const serialized = new Map<StoredCollection, string>();
  dirty.forEach((collection) => serialized.set(collection, serialize(snapshot, collection)));

  try {
    await saveCollections(snapshot, dirty);
    serialized.forEach((value, key) => {
      lastSerialized[key] = value;
    });
  } catch (err) {
    console.error('[store] remote write failed, will retry:', err instanceof Error ? err.message : err);
    scheduleRemote(2000);
  } finally {
    remoteWriting = false;
    if (remotePending) {
      remotePending = false;
      scheduleRemote(50);
    }
  }
}

/**
 * Synchronous, best-effort write used on SIGTERM/SIGINT so a deploy or restart
 * never drops the last mutation while the async write is still in flight.
 * Remote writes are awaited separately through flushRemote().
 */
export function flush(): void {
  if (!db) return;
  try {
    ensureDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.error('[store] flush failed', err);
  }
}

export async function flushRemote(): Promise<void> {
  if (remoteTimer) {
    clearTimeout(remoteTimer);
    remoteTimer = null;
  }
  let guard = 0;
  while (remoteWriting && guard < 100) {
    await new Promise((resolve) => setTimeout(resolve, 40));
    guard += 1;
  }
  if (remoteReady) await pushRemote();
}

export function mutate<T>(fn: (db: StudioDB) => T): T {
  const database = getDB();
  const result = fn(database);
  persist();
  return result;
}

export async function resetDB(): Promise<StudioDB> {
  const wasRemote = remoteReady;
  remoteReady = false;
  if (remoteTimer) {
    clearTimeout(remoteTimer);
    remoteTimer = null;
  }
  db = seedDB();
  lastSerialized = {};
  persist();

  if (wasRemote) {
    let failed = false;
    try {
      await resetRemoteStore();
      await saveCollections(db, ALL_COLLECTIONS);
      rememberSerialized(db, ALL_COLLECTIONS);
    } catch (err) {
      failed = true;
      console.error('[store] remote reset failed, keeping local seed:', err instanceof Error ? err.message : err);
    } finally {
      remoteReady = true;
    }
    if (failed) scheduleRemote(1500);
  }
  return db;
}

export function storeInfo() {
  const status = storageStatus();
  const driver = remoteReady ? configuredStorageDriver() : 'local-json';
  return {
    driver,
    target: remoteReady ? status.target : DATA_FILE,
    realtime: remoteReady && status.realtime,
    eventTable: status.table,
    channel: status.channel,
  };
}

export function storeDriver(): 'supabase' | 'postgres' | 'local-json' {
  return remoteReady ? configuredStorageDriver() : 'local-json';
}

export type { Collection };

export const storePaths = { DATA_DIR, DATA_FILE };
