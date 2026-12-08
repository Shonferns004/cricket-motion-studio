import { chromium } from 'playwright-core';
import fs from 'node:fs';

const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const base = process.env.ADMIN_URL ?? 'http://localhost:4173';
const out = 'C:\\Users\\Shon\\Desktop\\pro\\cricket_app\\admin\\.impeccable\\review';
fs.mkdirSync(out, { recursive: true });

const json = (route, body) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

const overview = {
  users: 184,
  teams: 12,
  matches: 46,
  liveMatches: 2,
  posts: 312,
  hiddenPosts: 7,
  tickers: 9,
  activeTickers: 4,
  orders: 38,
  revenue: 184500,
  recentMatches: [
    { id: 'match-9f31c2', status: 'live', created_at: Date.now() - 1000 * 60 * 22 },
    { id: 'match-2b77a4', status: 'completed', created_at: Date.now() - 1000 * 60 * 60 * 5 },
    { id: 'match-41cd90', status: 'setup', created_at: Date.now() - 1000 * 60 * 60 * 26 },
    { id: 'match-7ae115', status: 'abandoned', created_at: Date.now() - 1000 * 60 * 60 * 49 },
  ],
};

const posts = [
  { id: 'p1', kind: 'community', author: 'Kabir Rao', title: 'Riverside chase under lights', body: 'Two overs, nineteen needed. The ground went silent before the last six cleared the sightscreen.', likes: 214, hidden: false },
  { id: 'p2', kind: 'looking', author: 'Meera Shah', title: 'Seam bowler for Sunday, Pune', body: 'Our club needs one more quick for a 30-over friendly this Sunday. Ground is booked, kit is sorted.', likes: 41, hidden: false },
  { id: 'p3', kind: 'community', author: 'Dev Bhatt', title: 'Umpiring call of the tournament', body: 'Third umpire took four minutes on a stumping that everyone in the stand had already given out.', likes: 88, hidden: true },
];

const tickers = [
  { id: 't1', text: 'Riverside XI 42/1 (5.2) — Kabir 21*, Meera 9*', kind: 'score', sort_order: 1, active: true },
  { id: 't2', text: 'TITANS need 10 from 10 balls · Nova 184/4', kind: 'score', sort_order: 2, active: true },
  { id: 't3', text: 'Weekend coaching camp registrations close Friday', kind: 'promo', sort_order: 3, active: true },
  { id: 't4', text: 'Tournament final moved to Sunday 6:30 pm', kind: 'news', sort_order: 4, active: false },
];

const matches = [
  { matchId: 'match-9f31c2', status: 'live', score: { runs: 184, wickets: 4, overs: '18.2' }, venue: 'Riverside Oval', teamA: { shortName: 'NOVA', name: 'Nova Strikers' }, teamB: { shortName: 'TITANS', name: 'Titans XI' } },
  { matchId: 'match-2b77a4', status: 'completed', score: { runs: 162, wickets: 8, overs: '20.0' }, venue: 'Marine Drive', teamA: { shortName: 'ROYAL', name: 'Royal Premier' }, teamB: { shortName: 'ARENA', name: 'T20 Arena' } },
  { matchId: 'match-41cd90', status: 'setup', score: null, venue: 'Stadium Edge', teamA: { shortName: 'EDGE', name: 'Stadium Edge' }, teamB: { shortName: 'NEON', name: 'Neon Strike' } },
];

const users = [
  { id: 'u1', name: 'Kabir Rao', email: 'kabir@example.com', role: 'creator', created_at: Date.now() - 1000 * 60 * 60 * 24 * 420 },
  { id: 'u2', name: 'Meera Shah', email: 'meera@example.com', role: 'user', created_at: Date.now() - 1000 * 60 * 60 * 24 * 120 },
  { id: 'u3', name: 'Dev Bhatt', email: 'dev@example.com', role: 'admin', created_at: Date.now() - 1000 * 60 * 60 * 24 * 22 },
];

const orders = [
  { id: 'ord-8712', total: 2499, items_json: '[{"sku":"bat-1","qty":1},{"sku":"gloves","qty":1}]', created_at: Date.now() - 1000 * 60 * 60 * 7 },
  { id: 'ord-8711', total: 899, items_json: '[{"sku":"ball-6","qty":1}]', created_at: Date.now() - 1000 * 60 * 60 * 31 },
];

const overlays = [
  { id: 'o1', name: 'Neon Strike', slug: 'neon-strike', status: 'published', version: '1.0.0', description: 'Broadcast package with ticker and 19 graphics', updatedAt: Date.now() - 1000 * 60 * 60 * 10, manifest: { graphics: [{ key: 'ticker', name: 'Ticker' }, { key: 'scoreboard', name: 'Scoreboard' }, { key: 'event-six', name: 'Event · Six' }, { key: 'player-intro', name: 'Player intro' }] } },
  { id: 'o2', name: 'Royal Premier', slug: 'royal-premier', status: 'draft', version: '0.9.2', description: 'Gold sweep package', updatedAt: Date.now() - 1000 * 60 * 60 * 50, manifest: { graphics: [{ key: 'scoreboard', name: 'Scoreboard' }] } },
];

const analytics = {
  days: 30,
  since: Date.now() - 1000 * 60 * 60 * 24 * 30,
  totals: { impressions: 48210, uniqueViewers: 9134, profileOpens: 2611, followClicks: 1204, followCompleted: 876, dismissals: 3120, unfollows: 74, followsCreated: 655 },
  rates: { profileCtr: 5.4, followConversion: 72.8, dismissalRate: 6.5 },
  categories: [
    { category: 'Batting', impressions: 18240 },
    { category: 'Bowling', impressions: 12110 },
    { category: 'Fielding', impressions: 8400 },
    { category: 'Matchday', impressions: 5230 },
    { category: 'Coaching', impressions: 4230 },
  ],
  topSuggested: [
    { id: 's1', name: 'Kabir Rao', username: 'kabir21', impressions: 3120 },
    { id: 's2', name: 'Meera Shah', username: 'meera_9', impressions: 2440 },
    { id: 's3', name: 'Aryan Patel', username: 'aryanp', impressions: 1980 },
  ],
  topFollowed: [
    { id: 'f1', name: 'Riverside XI', username: 'riversidexi', follows: 184 },
    { id: 'f2', name: 'Kabir Rao', username: 'kabir21', follows: 121 },
  ],
};

const badges = {
  items: [
    { id: 'b1', name: 'Fifty Up', description: 'Score 50 or more in an innings', icon: '🏏', color: '#E8A317', active: true, earned: 142, rule: { metric: 'runs', op: '>=', value: 50, scope: 'match' } },
    { id: 'b2', name: 'Five-for', description: 'Take five wickets in an innings', icon: '🎯', color: '#086F8B', active: true, earned: 18, rule: { metric: 'wickets', op: '>=', value: 5, scope: 'match' } },
    { id: 'b3', name: 'Century Club', description: 'Reach three figures across a career', icon: '🏅', color: '#CF4324', active: false, earned: 6, rule: { metric: 'hundreds', op: '>=', value: 1, scope: 'career' } },
  ],
};

const weights = {
  weights: {
    batting_run: 1, batting_four: 1, batting_six: 2, batting_sr_pct: 0.5, batting_sr_cap: 0.2,
    batting_not_out: 4, bowling_wicket: 20, bowling_dot: 0.5, bowling_maiden: 6,
    bowling_economy_cap: 30, bowling_w3: 10, bowling_w5: 25, bowling_w10: 50,
    fielding_catch: 8, fielding_runout: 6, fielding_stumping: 6, pressure_weight: 0.3,
  },
};

function handler(route) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  if (path.endsWith('/api/admin/login')) return json(route, { ok: true });
  if (path.endsWith('/api/admin/overview')) return json(route, overview);
  if (path.endsWith('/api/admin/posts')) return json(route, posts);
  if (path.endsWith('/api/admin/tickers')) return json(route, tickers);
  if (path.endsWith('/api/admin/matches')) return json(route, matches);
  if (path.endsWith('/api/admin/users')) return json(route, users);
  if (path.endsWith('/api/admin/orders')) return json(route, orders);
  if (path.endsWith('/api/admin/overlays')) return json(route, overlays);
  if (path.endsWith('/api/admin/badges')) return json(route, badges);
  if (path.endsWith('/api/admin/mvp/weights')) return json(route, weights);
  if (path.includes('/api/admin/discovery/analytics')) return json(route, analytics);
  if (path.endsWith('/api/match-options')) return json(route, matches.map((m) => ({ ...m, matchId: m.matchId })));
  if (path.endsWith('/api/health')) return json(route, { ok: true });
  if (path.includes('/api/live/')) {
    return json(route, {
      score: { runs: 184, wickets: 4, overs: '18.2' },
      batters: [{ name: 'Kabir Rao', runs: 74, balls: 48 }, { name: 'Meera Shah', runs: 31, balls: 22 }],
      bowler: { name: 'Aryan Patel', overs: 3.2, runs: 28, wickets: 2 },
      thisOver: ['1', '4', 'W', '0', '6'],
    });
  }
  if (path.startsWith('/overlay/') || path.startsWith('/output/package/')) {
    return json(route, {});
  }
  return json(route, {});
}

const overlayMock = `<!doctype html><html><body style="margin:0;height:100vh;background:#06110f;font-family:sans-serif;overflow:hidden">
  <div style="position:absolute;left:4%;right:4%;bottom:18%;height:19%;background:#0b1116;border-top:2px solid #2f6b5e;display:flex;align-items:center;justify-content:space-between;padding:0 3%;color:#fff">
    <div><div style="font-size:11px;color:#8fd7c9">NOVA</div><div style="font-size:30px;font-weight:800">184/4</div></div>
    <div style="font-size:12px;color:#b9c6c3">OVERS 18.2 · CRR 10.04</div>
    <div style="text-align:right"><div style="font-size:11px;color:#8fd7c9">TITANS</div><div style="font-size:26px;font-weight:800">175/5</div></div>
  </div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:8%;background:#12181d;color:#d8e2df;font-size:12px;display:flex;align-items:center;padding:0 4%">Riverside XI 42/1 (5.2) — Kabir 21*</div>
</body></html>`;

const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });

// Login screen
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${base}/admin/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${out}\\admin-login.png` });
  await context.close();
}

// Authenticated screens
const tabs = ['overview', 'posts', 'tickers', 'overlays', 'scoring', 'discovery', 'badges', 'matches', 'users', 'orders'];

const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  localStorage.setItem('crikapp_admin_key', 'admin123');
  localStorage.setItem('crikapp_admin_base', 'http://localhost:4173');
});
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('PAGE ERROR', m.text()); });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
await page.route('**/api/**', handler);
await page.route('**/overlay/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: overlayMock }));
await page.route('**/output/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: overlayMock }));
await page.goto(`${base}/admin/`, { waitUntil: 'networkidle' });

for (const tab of tabs) {
  await page.getByRole('button', { name: new RegExp(`^${tab[0].toUpperCase()}${tab.slice(1)}$`, 'i') }).first().click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}\\admin-${tab}.png` });
}

// Editing badge panel
await page.getByRole('button', { name: /^Badges$/ }).first().click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: /New badge/ }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}\\admin-badge-editor.png` });

// Built-in scorebar setup (opened from the top bar, stays in the panel)
await page.getByRole('button', { name: /Overlay setup/ }).click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}\\admin-overlay-setup.png` });

// Back to imported packages
await page.getByRole('tab', { name: 'Imported packages' }).click();
await page.waitForTimeout(500);

// Mobile overview
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await mobile.addInitScript(() => {
  localStorage.setItem('crikapp_admin_key', 'admin123');
  localStorage.setItem('crikapp_admin_base', 'http://localhost:4173');
});
const mpage = await mobile.newPage();
await mpage.route('**/api/**', handler);
await mpage.goto(`${base}/admin/`, { waitUntil: 'networkidle' });
await mpage.waitForTimeout(700);
await mpage.screenshot({ path: `${out}\\admin-mobile.png`, fullPage: false });

await browser.close();
console.log('shots written');
