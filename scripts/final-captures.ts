import { chromium } from 'playwright-core';
import fs from 'node:fs';

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) console.log('PAGE ERROR', m.text()); });
const wait = (ms: number) => page.waitForTimeout(ms);
const out = '.impeccable/review/final';
fs.mkdirSync(out, { recursive: true });

// Dashboard
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Neon Strike', { timeout: 30000 });
await wait(4800);
await page.screenshot({ path: `${out}/dashboard.png` });

// Themes
await page.goto('http://localhost:5173/themes', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Royal Premier', { timeout: 30000 });
await wait(1200);
await page.screenshot({ path: `${out}/themes.png` });

// Studio with a selected layer
await page.goto('http://localhost:5173/studio/theme-neon-strike', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-element-name="Home score"]', { timeout: 30000 });
await wait(1500);
const score = page.locator('[data-element-name="Home score"]').first();
const sb = await score.boundingBox();
if (sb) await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
await wait(500);
await page.screenshot({ path: `${out}/studio.png` });

// Marketplace
await page.goto('http://localhost:5173/marketplace', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Neon Strike', { timeout: 30000 });
await wait(4800);
await page.screenshot({ path: `${out}/marketplace.png` });

// Match control with event cue
await page.goto('http://localhost:5173/match', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Program monitor', { timeout: 30000 });
await wait(1500);
const six = page.locator('button', { hasText: /^SIX$/ }).first();
if (await six.count()) await six.click();
await wait(2000);
await page.screenshot({ path: `${out}/match.png` });

// Packages + download
await page.goto('http://localhost:5173/packages?theme=theme-neon-strike', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Package contents', { timeout: 30000 });
await wait(1200);
await page.screenshot({ path: `${out}/packages.png` });
const downloadPromise = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
await page.locator('button', { hasText: /Export ZIP/ }).first().click();
const download = await downloadPromise;
if (download) {
  const p = await download.path();
  console.log('export', download.suggestedFilename(), p && fs.existsSync(p) ? fs.statSync(p).size : 'no file');
} else console.log('export download failed');

// Animation studio
await page.goto('http://localhost:5173/animation/theme-neon-strike?graphic=event-six', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Motion preview', { timeout: 30000 });
await wait(1000);
await page.screenshot({ path: `${out}/animation.png` });

// Assets
await page.goto('http://localhost:5173/assets', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Assets Library', { timeout: 30000 });
await wait(800);
await page.screenshot({ path: `${out}/assets.png` });

// Settings
await page.goto('http://localhost:5173/settings', { waitUntil: 'networkidle' });
await page.waitForSelector('text=External score adapter', { timeout: 30000 });
await wait(600);
await page.screenshot({ path: `${out}/settings.png` });

// Output scoreboard at full resolution with backdrop and still frame
await page.setViewportSize({ width: 1920, height: 1080 });
await page.goto('http://localhost:5173/output/theme-neon-strike/scoreboard?backdrop=1&t=4', { waitUntil: 'networkidle' });
await wait(800);
await page.screenshot({ path: `${out}/output-scoreboard.png` });

// Output six
await page.goto('http://localhost:5173/output/theme-neon-strike/event-six?t=4', { waitUntil: 'networkidle' });
await wait(800);
await page.screenshot({ path: `${out}/output-six.png` });

await browser.close();
