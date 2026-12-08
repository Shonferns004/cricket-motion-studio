import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
await page.goto('http://localhost:5173/studio/theme-neon-strike', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-element-name="Home score"]', { timeout: 30000 });
await page.waitForTimeout(800);
await page.locator('button[title="Templates"]').click();
await page.waitForTimeout(300);
console.log('add button', await page.locator('button', { hasText: 'Add template' }).count());
await page.screenshot({ path: '.impeccable/review/templates-before.png' });
await page.locator('button', { hasText: 'Add template' }).click();
await page.waitForTimeout(400);
console.log('modal', await page.locator('text=Blank canvases').count());
await page.screenshot({ path: '.impeccable/review/templates-modal.png' });
await page.locator('button', { hasText: 'Full HD' }).first().click();
await page.waitForTimeout(900);
console.log('custom active', await page.locator('text=Custom graphic 1920').count());
await page.screenshot({ path: '.impeccable/review/templates-blank.png' });
// add copy of current
await page.locator('button', { hasText: 'Copy current graphic' }).click();
await page.waitForTimeout(900);
console.log('copy active', await page.locator('text=copy copy').count(), await page.locator('text=· copy').count());
// close modal and open current templates list
const close = page.locator('[role="dialog"] button[aria-label="Close"]');
if (await close.count()) await close.click();
await page.waitForTimeout(500);
const countLabel = await page.locator('text=total').first().innerText().catch(() => '');
console.log('count label', countLabel);
await page.screenshot({ path: '.impeccable/review/templates-after.png' });
await page.waitForTimeout(1600); // let autosave run
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const url = page.url();
console.log('reload url', url);
const body = await page.locator('body').innerText();
console.log('persisted custom', body.includes('Custom graphic') || body.includes('copy'));
await browser.close();
