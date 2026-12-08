import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
await ctx.addInitScript(() => {
  localStorage.setItem('crikapp_admin_key', 'admin123');
  localStorage.setItem('crikapp_admin_base', 'http://localhost:4173');
});
const page = await ctx.newPage();
page.on('console', m => console.log('CONSOLE', m.type(), m.text()));
page.on('request', r => { if (r.url().includes('/api/')) console.log('REQ', r.method(), r.url()); });
page.on('response', r => { if (r.url().includes('/api/')) console.log('RES', r.status(), r.url()); });
page.on('requestfailed', r => console.log('FAILED', r.url(), r.failure()?.errorText));
await page.route('**/api/**', route => {
  console.log('INTERCEPT', route.request().url());
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ users: 1, teams: 1, matches: 1, liveMatches: 1, posts: 1, hiddenPosts: 0, tickers: 1, activeTickers: 1, orders: 1, revenue: 100, recentMatches: [] }) });
});
await page.goto('http://localhost:4173/admin/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('BODY', (await page.locator('body').innerText()).slice(0, 400));
console.log('FETCH', await page.evaluate(async () => { const r = await fetch('/api/admin/overview'); return r.status + ' ' + (await r.text()).slice(0, 100); }));
await browser.close();
