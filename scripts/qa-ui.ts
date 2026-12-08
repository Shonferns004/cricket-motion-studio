import { chromium } from 'playwright-core';

const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('console', (m) => {
  if (m.type() === 'error') console.log('PAGE ERROR', m.text());
});
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));

const url = process.env.STUDIO_URL ?? 'http://localhost:5173';
await page.goto(`${url}/studio/theme-neon-strike`, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-element-name="Home score"]', { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: '.impeccable/review/qa-studio.png' });

const before = await page.locator('[data-element-id]').count();
await page.locator('button[title="Shapes"]').click();
await page.locator('button[title="Rectangle"]').click();
const stageBox = await page.locator('[data-canvas-bg]').first().boundingBox();
if (stageBox) {
  const cx = stageBox.x + stageBox.width / 2;
  const cy = stageBox.y + stageBox.height / 2;
  await page.mouse.move(cx - 90, cy - 60);
  await page.mouse.down();
  await page.mouse.move(cx + 90, cy + 60, { steps: 8 });
  await page.mouse.up();
}
await page.waitForTimeout(400);
const after = await page.locator('[data-element-id]').count();
console.log('add rectangle layers', before, '->', after);

await page.keyboard.press('Control+z');
await page.waitForTimeout(300);
const undone = await page.locator('[data-element-id]').count();
console.log('undo layers', undone);

const score = page.locator('[data-element-name="Home score"]').first();
const box = await score.boundingBox();
if (box) {
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(400);
}
console.log('selected inspector', await page.locator('text=Transform').count());
const textArea = page.locator('textarea').first();
if (await textArea.count()) {
  await textArea.fill('999/9');
  await page.locator('body').click({ position: { x: 700, y: 200 } });
  await page.waitForTimeout(300);
  const label = await page.locator('[data-element-name="Home score"]').first().innerText();
  console.log('score text after edit', label.replace(/\s+/g, ' ').slice(0, 40));
}
await page.screenshot({ path: '.impeccable/review/qa-studio-edited.png' });

await page.goto(`${url}/themes`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.screenshot({ path: '.impeccable/review/qa-themes.png' });

await page.goto(`${url}/marketplace`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.screenshot({ path: '.impeccable/review/qa-marketplace.png', fullPage: true });

await page.goto(`${url}/match`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const sixCue = page.locator('button', { hasText: /^SIX$/ }).first();
if (await sixCue.count()) {
  await sixCue.click();
  await page.waitForTimeout(500);
}
const monitorText = await page.locator('body').innerText();
console.log('match SIX visible', monitorText.includes('SIX'));
await page.screenshot({ path: '.impeccable/review/qa-match.png' });

await page.goto(`${url}/packages`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.screenshot({ path: '.impeccable/review/qa-packages.png' });

await page.goto(`${url}/animation/theme-neon-strike?graphic=event-wicket`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1100);
await page.screenshot({ path: '.impeccable/review/qa-animation.png' });

await page.goto(`${url}/settings`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await page.screenshot({ path: '.impeccable/review/qa-settings.png' });

await browser.close();
