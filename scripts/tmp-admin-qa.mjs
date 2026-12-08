import { chromium } from 'playwright-core';

const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const base = 'http://localhost:4173';
const errors = [];
const requests = [];

const ok = (route, body = {}) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

const rows = {
  posts: [{ id: 'p1', kind: 'community', author: 'Kabir', title: 'Chase under lights', body: 'Two overs, nineteen needed.', likes: 12, hidden: false }],
  tickers: [{ id: 't1', text: 'NOVA 184/4', kind: 'score', sort_order: 1, active: true }],
  matches: [{ matchId: 'match-1', status: 'live', score: { runs: 184, wickets: 4, overs: '18.2' }, venue: 'Oval', teamA: { shortName: 'NOVA', name: 'Nova' }, teamB: { shortName: 'TITANS', name: 'Titans' } }],
  overlays: [{ id: 'o1', name: 'Neon Strike', slug: 'neon-strike', status: 'published', version: '1.0.0', description: 'Package', updatedAt: Date.now(), manifest: { graphics: [{ key: 'ticker', name: 'Ticker' }, { key: 'scoreboard', name: 'Scoreboard' }] } }],
  badges: { items: [{ id: 'b1', name: 'Fifty Up', description: 'Fifty', icon: '🏏', color: '#E8A317', active: true, earned: 3, rule: { metric: 'runs', op: '>=', value: 50, scope: 'match' } }] },
  weights: { weights: { batting_run: 1, bowling_wicket: 20 } },
};

function handler(route) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();
  if (!path.includes('/api/')) return route.fallback();
  requests.push(`${method} ${path}${url.search}`);
  if (method !== 'GET') return ok(route, { ok: true });

  if (path.endsWith('/admin/overview')) {
    return ok(route, { users: 1, teams: 1, matches: 1, liveMatches: 1, posts: 1, hiddenPosts: 0, tickers: 1, activeTickers: 1, orders: 1, revenue: 1000, recentMatches: [] });
  }
  if (path.endsWith('/admin/posts')) return ok(route, rows.posts);
  if (path.endsWith('/admin/tickers')) return ok(route, rows.tickers);
  if (path.endsWith('/admin/matches')) return ok(route, rows.matches);
  if (path.endsWith('/admin/users')) return ok(route, []);
  if (path.endsWith('/admin/orders')) return ok(route, []);
  if (path.endsWith('/admin/overlays')) return ok(route, rows.overlays);
  if (path.endsWith('/admin/badges')) return ok(route, rows.badges);
  if (path.endsWith('/admin/mvp/weights')) return ok(route, rows.weights);
  if (path.includes('/admin/discovery/analytics')) return ok(route, { days: 7, since: Date.now(), totals: {}, rates: {}, categories: [], topSuggested: [], topFollowed: [] });
  if (path.endsWith('/match-options')) return ok(route, rows.matches);
  if (path.endsWith('/api/health')) return ok(route, { ok: true });
  if (path.includes('/api/live/')) {
    return ok(route, { score: { runs: 10, wickets: 1, overs: '2.1' }, batters: [], bowler: null, thisOver: ['1', '4'] });
  }
  return ok(route, {});
}

const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(`console: ${m.text()}`); });
await page.route('**/api/**', handler);
await page.goto(`${base}/admin/`, { waitUntil: 'networkidle' });

// Login flow
await page.getByLabel('Admin key').fill('admin123');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByRole('heading', { name: 'Matchday control room.' }).waitFor();
console.log('login ok');

// Tickers: create
await page.getByRole('button', { name: /^Tickers$/ }).click();
await page.getByPlaceholder(/Riverside XI/).fill('Test line 42/1');
await page.getByRole('button', { name: 'Create' }).click();
await page.getByText('Ticker created').waitFor();
console.log('ticker create ok');

// Posts: hide
await page.getByRole('button', { name: /^Posts$/ }).click();
await page.getByRole('button', { name: 'Hide' }).first().click();
await page.getByText('Post hidden').waitFor();
console.log('post hide ok');

// Matches: change status
await page.getByRole('button', { name: /^Matches$/ }).click();
await page.getByLabel('Status for match-1').selectOption('completed');
await page.getByRole('button', { name: 'Save' }).click();
await page.getByText('Match status updated').waitFor();
console.log('match save ok');

// Overlays: open large + close
await page.getByRole('button', { name: /^Overlays$/ }).click();
await page.getByRole('button', { name: /Open large/ }).click();
await page.getByRole('dialog', { name: 'Large overlay preview' }).waitFor();
await page.getByRole('button', { name: /Close/ }).click();
console.log('overlay modal ok');

// Scoring: run 4 + undo
await page.getByRole('button', { name: /^Scoring$/ }).click();
await page.getByRole('button', { name: '4 runs' }).click();
await page.getByText('Score updated').waitFor();
await page.getByRole('button', { name: /Undo last ball/ }).click();
await page.getByText('Last ball undone').waitFor();
console.log('scoring ok');

// Discovery: change range
await page.getByRole('button', { name: /^Discovery$/ }).click();
await page.getByLabel('Range').selectOption('7');
await page.waitForTimeout(500);
console.log('discovery ok');

// Badges: create
await page.getByRole('button', { name: /^Badges$/ }).click();
await page.getByRole('button', { name: /New badge/ }).click();
await page.getByPlaceholder('Fifty Up').fill('Test badge');
await page.getByRole('button', { name: 'Create badge' }).click();
await page.getByText('Badge created').waitFor();
console.log('badge create ok');

// Keyboard focus visibility smoke
await page.keyboard.press('Tab');
const focus = await page.evaluate(() => document.activeElement?.tagName);
console.log('tab focus ->', focus);

console.log('REQUESTS');
console.log([...new Set(requests)].join('\n'));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');

// Wider/narrower layout captures
for (const [w, h, name] of [[1280, 800, 'admin-1280'], [1024, 768, 'admin-1024']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(() => {
    localStorage.setItem('crikapp_admin_key', 'admin123');
    localStorage.setItem('crikapp_admin_base', 'http://localhost:4173');
  });
  const p = await ctx.newPage();
  await p.route('**/api/**', handler);
  await p.goto(`${base}/admin/`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `C:\\Users\\Shon\\Desktop\\pro\\cricket_app\\admin\\.impeccable\\review\\${name}.png` });
  await ctx.close();
}

await browser.close();
