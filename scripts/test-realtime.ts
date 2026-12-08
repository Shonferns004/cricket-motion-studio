import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { supabaseEnv } from '../server/supabase';

/**
 * End-to-end realtime check:
 *   1. subscribe as the browser does (anon key, postgres_changes INSERT)
 *   2. wait for SUBSCRIBED
 *   3. POST a graphic cue to the running API
 *   4. assert the event arrives on the subscription
 *
 * Start the API first (`npm run dev` or `npm start`), then run
 * `npm run test:realtime`. Exits non-zero on failure.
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

loadLocalEnv();

const API = process.env.STUDIO_API_URL ?? 'http://127.0.0.1:8787';
const EVENT_TIMEOUT_MS = 20_000;
const SUBSCRIBE_TIMEOUT_MS = 10_000;

async function main() {
  const env = supabaseEnv();
  if (!env.url || !env.anonKey) {
    console.log('✗ SUPABASE_URL and SUPABASE_ANON_KEY are required for the realtime check.');
    process.exitCode = 1;
    return;
  }

  const client = createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });

  const marker = `realtime-check-${Date.now()}`;
  let subscribedOk = false;

  let onEvent: (event: { topic: string; nonce?: number } | null) => void = () => {};
  const received = new Promise<{ topic: string; nonce?: number } | null>((resolve) => {
    onEvent = resolve;
  });

  let onSubscribed: () => void = () => {};
  let onSubscribeFailed: (reason: string) => void = () => {};
  const subscribed = new Promise<void>((resolve, reject) => {
    onSubscribed = resolve;
    onSubscribeFailed = (reason) => reject(new Error(reason));
  });

  const channel = client
    .channel('cms-studio')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'studio_events' },
      (payload) => {
        const row = payload.new as { topic?: string; payload?: { nonce?: number; source?: string } };
        if (row?.payload?.source === marker) onEvent({ topic: row.topic ?? '', nonce: row.payload?.nonce });
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        subscribedOk = true;
        console.log('• Subscribed as anon to studio_events');
        onSubscribed();
      } else if (!subscribedOk && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')) {
        console.log(`✗ subscription ${status}`);
        onSubscribeFailed(status);
      }
    });

  try {
    await Promise.race([
      subscribed,
      new Promise((_, reject) => setTimeout(() => reject(new Error('subscribe timeout')), SUBSCRIBE_TIMEOUT_MS)),
    ]);
  } catch (err) {
    console.log(`✗ Could not subscribe: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    await client.removeAllChannels();
    return;
  }

  const nonce = Date.now();
  const response = await fetch(`${API}/api/graphics/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      themeId: 'theme-neon-strike',
      matchId: 'match-1',
      graphic: 'event-six',
      nonce,
      source: marker,
    }),
  });
  if (!response.ok) {
    console.log(`✗ API command failed: ${response.status} ${await response.text()}`);
    process.exitCode = 1;
    await client.removeAllChannels();
    return;
  }
  console.log('• Cue accepted by the API');

  const event = await Promise.race([
    received,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), EVENT_TIMEOUT_MS)),
  ]);

  if (!event) {
    console.log('✗ No realtime event received. Check that schema.sql ran and studio_events is published.');
    process.exitCode = 1;
  } else {
    console.log(`✓ Realtime event received: ${event.topic} (nonce ${event.nonce ?? '—'})`);
  }

  await client.removeChannel(channel);
  await client.removeAllChannels();
  // Realtime keeps a websocket open; make the CLI exit deterministically.
  setTimeout(() => process.exit(process.exitCode ?? 0), 100);
}

void main();
