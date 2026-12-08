import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')]),
);
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const users = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
console.log(users.error ? users.error.message : users.data.users.map((u) => ({
  id: u.id,
  email: u.email,
  confirmed: Boolean(u.email_confirmed_at),
  confirmedAt: u.email_confirmed_at,
  lastSignIn: u.last_sign_in_at,
  bannedUntil: u.banned_until,
  createdAt: u.created_at,
})));
const profiles = await admin.from('studio_records').select('id,data').eq('collection', 'profiles');
console.log('profiles', profiles.data?.map((p) => ({ id: p.id, email: p.data.email, name: p.data.name })));
const owners = await admin.from('studio_records').select('id,data').eq('collection', 'themeOwners');
console.log('owners', owners.data?.map((o) => ({ theme: o.id, owner: o.data.ownerId })));
