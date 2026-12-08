import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ADMIN = path.resolve('C:/Users/Shon/Desktop/pro/cricket_app/admin/dist');
const OVERLAY = path.resolve('C:/Users/Shon/Desktop/pro/cricket_app/backend/public/overlay');
const PORT = 4182;

const chase = {
  matchId: 'match-3',
  overs: 20,
  teamA: { id: 'a', name: 'Blaze XI', shortName: 'BLAZE', color: 0xb3141e },
  teamB: { id: 'b', name: 'Iron', shortName: 'IRON', color: 0x3a4754 },
  battingTeamId: 'b',
  target: 193,
  score: { runs: 160, wickets: 6, overs: '17.4', legalBalls: 106, runRate: 9.06 },
  batters: [
    { name: 'Luca Duarte', runs: 38, balls: 26, onStrike: true },
    { name: 'Aarav Menon', runs: 12, balls: 9, onStrike: false },
  ],
  bowler: { name: 'Samir Qureshi', runs: 21, wickets: 3, overs: '3.4' },
  thisOver: ['1', '4', 'W', '2', '6', '0'],
  partnership: { runs: 24, balls: 17 },
  sixes: 7,
};

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendFile(res, root, rel) {
  const file = path.resolve(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('not found');
  }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  if (p === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end('{"ok":true}');
  }
  if (p === '/api/live' || p.startsWith('/api/live/')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(p === '/api/live' ? [chase] : chase));
  }
  if (p.startsWith('/api/tickers')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify([{ id: 't1', kind: 'score', text: 'BLAZE 192/7 (20.0) — Luca Duarte 38*' }]));
  }
  if (p === '/api/match-options') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify([chase]));
  }
  if (p.startsWith('/api/admin/overlays')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end('[]');
  }
  if (p.startsWith('/api/admin/overview')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ users: 1, teams: 1, matches: 1, liveMatches: 1, posts: 1, hiddenPosts: 0, tickers: 1, activeTickers: 1, orders: 0, revenue: 0, recentMatches: [] }));
  }
  if (p.startsWith('/api/admin/')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end('[]');
  }

  if (p.startsWith('/overlay/')) {
    return sendFile(res, OVERLAY, p.replace(/^\/overlay\/?/, '') || 'index.html');
  }
  if (p.startsWith('/admin')) {
    const rel = p.replace(/^\/admin\/?/, '');
    if (rel && fs.existsSync(path.resolve(ADMIN, rel))) return sendFile(res, ADMIN, rel);
    return sendFile(res, ADMIN, 'index.html');
  }
  res.writeHead(404);
  res.end('not found');
});

await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript((port) => {
  localStorage.setItem('crikapp_admin_key', 'admin123');
  localStorage.setItem('crikapp_admin_base', `http://127.0.0.1:${port}`);
}, PORT);
const page = await context.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto(`http://127.0.0.1:${PORT}/admin/`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /Overlay setup/ }).click();
await page.waitForTimeout(1800);
await page.screenshot({ path: 'C:/Users/Shon/Desktop/pro/cricket_app/admin/.impeccable/review/admin-overlay-real.png' });

await browser.close();
server.close();
console.log('admin overlay shot written');
