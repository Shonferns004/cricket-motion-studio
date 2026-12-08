import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve('C:/Users/Shon/Desktop/pro/cricket_app/backend/public/overlay');
const PORT = 4181;
const OUT = 'C:/Users/Shon/Desktop/pro/cricket_app/backend/public/overlay';

const chase = {
  matchId: 'match-3',
  overs: 20,
  venue: 'Edge Arena',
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

const firstInnings = {
  ...chase,
  target: 0,
  battingTeamId: 'a',
  score: { runs: 52, wickets: 1, overs: '5.3', legalBalls: 33, runRate: 9.45 },
  batters: [
    { name: 'Dev Bhatt', runs: 27, balls: 18, onStrike: true },
    { name: 'Kabir Rao', runs: 21, balls: 13, onStrike: false },
  ],
  bowler: { name: 'Aryan Patel', runs: 18, wickets: 1, overs: '2.3' },
  thisOver: ['0', '1', '6', '0', '4'],
  partnership: { runs: 40, balls: 27 },
  sixes: 4,
};

let current = chase;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === '/api/live' || url.pathname.startsWith('/api/live/')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(url.pathname === '/api/live' ? [current] : current));
  }
  if (url.pathname.startsWith('/api/tickers')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify([
      { id: 't1', kind: 'score', text: 'BLAZE 192/7 (20.0) — Luca Duarte 38*' },
      { id: 't2', kind: 'news', text: 'Iron need 33 from 14 balls to win the Edge League final' },
      { id: 't3', kind: 'promo', text: 'Weekend coaching camp registrations close Friday' },
    ]));
  }
  if (url.pathname === '/__set') {
    current = url.searchParams.get('first') === '1' ? firstInnings : chase;
    res.writeHead(200);
    return res.end('ok');
  }
  const file = path.resolve(ROOT, url.pathname.replace(/^\/overlay\/?/, '') || 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('not found');
  }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});

async function shoot(name, query, viewport = { width: 1920, height: 1080 }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', name, e.message));
  await page.goto(`http://127.0.0.1:${PORT}/overlay/${query}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/${name}` });
  await page.close();
}

await shoot('overlay-demo.png', '?preview=1');
await shoot('overlay-chase.png', '?');
await fetch(`http://127.0.0.1:${PORT}/__set?first=1`);
await shoot('overlay-first.png', '?ticker=0');
await fetch(`http://127.0.0.1:${PORT}/__set`);
await shoot('overlay-light.png', '?theme=light&ticker=0');
await shoot('overlay-top.png', '?barPos=top&ticker=0', { width: 1280, height: 720 });

{
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${PORT}/overlay/?preview=1&scale=0.5`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/overlay-scaled.png` });
  await page.close();
}

await browser.close();
server.close();
console.log('overlay shots written');
