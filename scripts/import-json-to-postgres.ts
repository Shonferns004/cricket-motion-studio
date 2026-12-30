import fs from 'node:fs';
import path from 'node:path';
import type { StudioDB } from '../src/domain/types';
import { loadSnapshot, postgresEnv, postgresTarget, saveCollections } from '../server/postgres';
import { ALL_COLLECTIONS, COLLECTIONS } from '../server/supabase';

/**
 * Copy the workspace from a local studio.json mirror into a directly connected
 * PostgreSQL database (DATABASE_URL).
 *
 *   npm run db:import            # uses server/data/studio.json
 *   npm run db:import -- path/to/studio.json
 *
 * The target is made to mirror the source: every collection is upserted and
 * rows in PostgreSQL that are not in the JSON file are removed.
 */

function loadLocalEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.resolve(process.cwd(), name);
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    source.split(/\r?\n/).forEach((line) => {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (!match) return;
      const key = match[1];
      const value = match[2].replace(/^['"]|['"]$/g, '');
      if (process.env[key] === undefined) process.env[key] = value;
    });
  }
}

function normalize(raw: Partial<StudioDB>): StudioDB {
  const db = { ...raw } as StudioDB;
  for (const collection of COLLECTIONS) {
    if (!Array.isArray(db[collection])) (db as unknown as Record<string, unknown[]>)[collection] = [];
  }
  if (!db.settings || typeof db.settings !== 'object') db.settings = {};
  return db;
}

async function main() {
  loadLocalEnv();
  if (!postgresEnv().configured) {
    console.error('✗ DATABASE_URL is not set in .env (or the environment).');
    process.exitCode = 1;
    return;
  }

  const source = path.resolve(process.cwd(), process.argv[2] ?? 'server/data/studio.json');
  if (!fs.existsSync(source)) {
    console.error(`✗ Source file not found: ${source}`);
    process.exitCode = 1;
    return;
  }

  const db = normalize(JSON.parse(fs.readFileSync(source, 'utf8')) as Partial<StudioDB>);
  console.log(`\nImporting ${source}\n       →  ${postgresTarget()}\n`);
  for (const collection of COLLECTIONS) {
    console.log(`  ${collection.padEnd(16)} ${String((db[collection] as unknown[]).length).padStart(4)}`);
  }
  console.log(`  ${'settings'.padEnd(16)} ${String(Object.keys(db.settings).length).padStart(4)} keys\n`);

  // Read first so knownIds reflects the remote rows; the save then prunes
  // anything that is not in the imported document.
  await loadSnapshot();
  await saveCollections(db, ALL_COLLECTIONS);

  const after = await loadSnapshot();
  console.log('✓ Import complete. Rows now in PostgreSQL:');
  for (const collection of COLLECTIONS) {
    const expected = (db[collection] as unknown[]).length;
    const actual = after ? (after[collection] as unknown[]).length : 0;
    console.log(`  ${collection.padEnd(16)} ${String(actual).padStart(4)} ${actual === expected ? '✓' : `✗ expected ${expected}`}`);
  }
  console.log('');
}

void main();
