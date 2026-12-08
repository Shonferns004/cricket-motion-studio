import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
const wait = (ms: number) => page.waitForTimeout(ms);
const out = '.impeccable/review/light';
for (const [name, path, select] of [
  ['match', '/match', 'text=Program monitor'],
  ['animation', '/animation/theme-neon-strike?graphic=event-six', 'text=Motion preview'],
  ['marketplace', '/marketplace', 'text=Featured package'],
  ['packages', '/packages?theme=theme-neon-strike', 'text=Package contents'],
  ['settings', '/settings', 'text=External score adapter'],
  ['assets', '/assets', 'text=Assets Library'],
] as const) {
  await page.goto(`http://localhost:5173${path}`, { waitUntil: 'networkidle' });
  await page.waitForSelector(select, { timeout: 30000 });
  await wait(900);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('captured', name);
}
await browser.close();
