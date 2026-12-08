 import { makeStarterThemes } from './src/domain/themes';
import { STARTER_MATCHES } from './src/domain/match';
import { BLOCKS } from './src/domain/components';
import { buildThemePackage } from './src/lib/packageIO';
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright-core';

const out = 'C:/Users/Shon/AppData/Local/Temp/opencode/scorebar-preview';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const theme = makeStarterThemes()[0];
const graphic = theme.graphics.find((g) => g.key === 'scoreboard') ?? theme.graphics[0];
const block = BLOCKS.find((b) => b.id === 'scorebar');
if (!block) throw new Error('scorebar block missing');
const el = block.build(theme);
graphic.elements.push(el);

const result = await buildThemePackage(theme, STARTER_MATCHES[0]);
const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
for (const [name, entry] of Object.entries(zip.files)) {
  if (entry.dir) continue;
  const file = path.join(out, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await entry.async('uint8array')));
}

const types: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.css': 'text/css',
};
const root = path.resolve(out);
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const file = path.join(root, url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('nope'); return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise<void>((resolve) => server.listen(4321, '127.0.0.1', () => resolve()));

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('PAGE ERROR', m.text()); });
await page.goto('http://127.0.0.1:4321/renderer/index.html?play=1&loop=0', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
await page.screenshot({ path: path.join(out, 'shots', 'full.png') });
await page.screenshot({ path: path.join(out, 'shots', 'bar.png'), clip: { x: 0, y: 900, width: 1920, height: 180 } });
console.log('shots written', result.size);
await browser.close();
server.close();
