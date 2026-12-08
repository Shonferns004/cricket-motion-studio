import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (match) env[match[1]] = match[2].trim();
}

const db = JSON.parse(fs.readFileSync('server/data/studio.json', 'utf8'));
const collections = [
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
];

const rows = [];
for (const collection of collections) {
  for (const item of db[collection] ?? []) rows.push({ collection, id: String(item.id), data: item });
}
rows.push({ collection: 'settings', id: 'workspace', data: db.settings ?? {} });

const client = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const batches = [];
let current = [];
let bytes = 0;
for (const row of rows) {
  const size = JSON.stringify(row.data).length;
  if (current.length && (current.length >= 10 || bytes + size > 4_000_000)) {
    batches.push(current);
    current = [];
    bytes = 0;
  }
  current.push({ ...row, updated_at: new Date().toISOString() });
  bytes += size;
}
if (current.length) batches.push(current);

for (const batch of batches) {
  const { error } = await client.from('studio_records').upsert(batch, { onConflict: 'collection,id' });
  if (error) {
    console.error('write failed:', error.message);
    process.exit(1);
  }
}

const { count, error } = await client.from('studio_records').select('collection', { count: 'exact', head: false });
if (error) {
  console.error('verify failed:', error.message);
  process.exit(1);
}
console.log(`migrated ${rows.length} rows into ${env.SUPABASE_URL} (target now ${count} rows)`);
