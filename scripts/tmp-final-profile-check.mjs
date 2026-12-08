import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')]),
);
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { data } = await admin.from('studio_records').select('collection,id,data');
const profiles = (data ?? []).filter((r) => r.collection === 'profiles');
console.log('profiles', profiles.map((p) => p.data.email));
console.log('themeOwners', (data ?? []).filter((r) => r.collection === 'themeOwners').map((o) => o.data.ownerId));
console.log('themes', (data ?? []).filter((r) => r.collection === 'themes').map((t) => t.id));
