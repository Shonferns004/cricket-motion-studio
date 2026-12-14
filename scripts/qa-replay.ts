import { chromium } from 'playwright-core';

/**
 * Replay QA: captures key stinger frames, runs the live sequence and asserts the
 * cut-point contract. Usage:
 *   STUDIO_URL=http://localhost:5173 THEME=theme-neon-strike npx tsx scripts/qa-replay.ts
 */
const executablePath = process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const base = process.env.STUDIO_URL ?? 'http://localhost:5173';
const theme = process.env.THEME ?? 'theme-neon-strike';
const outDir = process.env.OUT_DIR ?? '.impeccable/review/replay';

const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', (event) => console.log('PAGE EXCEPTION', event.message));

const frames: Array<[string, string, number]> = [
  ['replay-in', 'in-030', 0.3],
  ['replay-in', 'in-090', 0.9],
  ['replay-in', 'in-135', 1.35],
  ['replay-in', 'in-270', 2.7],
  ['replay-overlay', 'overlay-120', 1.2],
  ['replay-out', 'out-050', 0.5],
  ['replay-out', 'out-090', 0.9],
];

for (const [graphic, label, time] of frames) {
  await page.goto(`${base}/output/${theme}?graphic=${graphic}&t=${time}&backdrop=1&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${label}.png` });
  console.log('captured', label);
}

await page.goto(`${base}/output/${theme}?graphic=scoreboard&backdrop=1&debug=1`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await page.evaluate(() => {
  window.__events = [];
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (typeof data.type === 'string' && data.type.startsWith('cms:')) {
      window.__events.push({ type: data.type, at: performance.now() });
    }
  });
});
await page.evaluate(() => window.CMS_OUTPUT?.replay());
await page.waitForTimeout(3200);
await page.screenshot({ path: `${outDir}/sequence-2-overlay.png` });
await page.evaluate(() => window.CMS_OUTPUT?.out());
await page.waitForTimeout(3400);
await page.screenshot({ path: `${outDir}/sequence-4-restored.png` });

const events = await page.evaluate(() => window.__events ?? []);
const types = events.map((event) => event.type);
const expected = ['cms:replay-in', 'cms:replay-switch', 'cms:replay-active', 'cms:replay-out', 'cms:live-switch', 'cms:live'];
const ok = expected.every((type) => types.includes(type));
console.log('cut-point events', types.join(' -> '));
console.log(ok ? 'replay sequence OK' : `replay sequence missing: ${expected.filter((type) => !types.includes(type)).join(', ')}`);

await browser.close();
process.exitCode = ok ? 0 : 1;
