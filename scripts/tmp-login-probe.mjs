import fs from 'node:fs';
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')]),
);
const anon = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
const res = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: anon },
  body: JSON.stringify({ email: 'shawnferns004@gmail.com', password: 'definitely-wrong-probe' }),
});
const body = await res.json().catch(() => ({}));
console.log('status', res.status);
console.log('error', body.error, body.error_description, body.msg, body.message);
console.log('rate limit headers', Object.fromEntries([...res.headers].filter(([k]) => /rate|retry/i.test(k))));
