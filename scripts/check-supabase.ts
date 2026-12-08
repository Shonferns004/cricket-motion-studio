import fs from 'node:fs';
import path from 'node:path';
import { adminClient, supabaseEnv } from '../server/supabase';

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

loadLocalEnv();

async function main() {
  const env = supabaseEnv();
  console.log('\nCricket Motion Studio · Supabase check\n');

  if (!env.url) {
    console.log('✗ SUPABASE_URL is not set.');
    console.log('  Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ANON_KEY to .env.');
    process.exitCode = 1;
    return;
  }
  console.log(`• Project          ${env.url}`);
  if (!env.serviceKey) {
    console.log('✗ SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) is not set — the server cannot persist.');
    process.exitCode = 1;
    return;
  }
  console.log('• Service/secret   present');
  console.log(`• Anon key         ${env.anonKey ? 'present (browser realtime enabled)' : 'MISSING (browser realtime disabled)'}`);

  const client = adminClient();
  if (!client) {
    console.log('✗ Could not create a Supabase client.');
    process.exitCode = 1;
    return;
  }

  const records = await client.from('studio_records').select('collection', { count: 'exact' }).limit(1);
  if (records.error) {
    console.log(`✗ studio_records           ${records.error.message}`);
    console.log('  Run supabase/schema.sql in the SQL editor (or `npx supabase db push`).');
    process.exitCode = 1;
    return;
  }
  console.log(`✓ studio_records           reachable (${records.count ?? 0} rows)`);

  const events = await client.from('studio_events').select('id', { count: 'exact' }).limit(1);
  if (events.error) {
    console.log(`✗ studio_events            ${events.error.message}`);
    console.log('  Run supabase/schema.sql again to create the event log.');
    process.exitCode = 1;
  } else {
    console.log(`✓ studio_events            reachable (${events.count ?? 0} rows)`);
  }

  if (env.anonKey) {
    const { createClient } = await import('@supabase/supabase-js');
    const anon = createClient(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const readable = await anon.from('studio_events').select('id', { count: 'exact' }).limit(1);
    if (readable.error) {
      console.log(`✗ anon read on studio_events ${readable.error.message}`);
      console.log('  Re-run schema.sql so the "studio events are readable" policy exists.');
      process.exitCode = 1;
    } else {
      console.log('✓ anon read on studio_events (realtime can subscribe)');
    }
    await anon.removeAllChannels();
  }

  if (records.count === 0) {
    console.log('\nThe workspace is empty. Start the server (`npm run dev` or `npm start`) to seed and hydrate.');
  } else {
    console.log('\nReady. Start the server; it hydrates the workspace from Supabase on boot.');
  }
  console.log('');
}

void main();
