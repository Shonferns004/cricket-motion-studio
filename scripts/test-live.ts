import { io } from 'socket.io-client';

const url = 'http://127.0.0.1:8787';
const output = io(url, { transports: ['websocket'] });
const control = io(url, { transports: ['websocket'] });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

output.on('connect', () => {
  output.emit('output:join', { themeId: 'theme-neon-strike', matchId: 'match-1' });
});
control.on('connect', async () => {
  await wait(150);
  control.emit('graphics:command', { themeId: 'theme-neon-strike', matchId: 'match-1', graphic: 'event-six', nonce: 1, event: { title: 'SIX', player: 'Arjun Rehan' } });
  await wait(250);
  control.emit('match:push', { match: undefined });
  await wait(250);
  const res = await fetch(`${url}/api/matches/match-1/ball`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome: '6' }) });
  console.log('ball status', res.status);
  const data = await res.json();
  console.log('ball trigger', data.data?.trigger, 'runs', data.data?.match?.innings?.[1]?.runs);
  const listings = await fetch(`${url}/api/listings`).then((r) => r.json());
  console.log('listings', listings.data?.length, 'first rating', listings.data?.[0]?.rating);
  const review = await fetch(`${url}/api/listings/listing-neon-strike/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ author: 'Automated check', rating: 5, body: 'Package exported and rendered cleanly in the standalone renderer.' }),
  });
  console.log('review status', review.status);
  const paid = await fetch(`${url}/api/purchases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listingId: 'listing-neon-strike' }),
  });
  console.log('paid purchase', paid.status, (await paid.json()).error?.code);
  const free = await fetch(`${url}/api/purchases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listingId: 'listing-neon-strike', mode: 'demo', buyerName: 'Automated check' }),
  });
  console.log('eval licence', free.status, (await free.json()).data?.status);
  const validate = await fetch(`${url}/api/packages/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ manifest: { schemaVersion: '1.0' } }),
  });
  console.log('validation status', validate.status, (await validate.json()).data?.ok);
  setTimeout(() => process.exit(0), 500);
});

let received = 0;
output.on('graphics:command', (cmd) => {
  received += 1;
  console.log('output received', cmd.graphic, cmd.event?.title);
});
output.on('match:update', (m) => console.log('output match update', m?.id, m?.innings?.[1]?.runs));
setTimeout(() => {
  console.log('total commands received', received);
  process.exit(0);
}, 8000);
