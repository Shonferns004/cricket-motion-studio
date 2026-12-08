import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
const wait = (ms: number) => page.waitForTimeout(ms);

await page.goto('http://localhost:5173/themes?create=1', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Create a cricket theme', { timeout: 30000 });
const modal = page.locator('[role="dialog"]');
await modal.locator('input').first().fill('QA Broadcast Theme');
await modal.locator('button', { hasText: 'Stadium Edge' }).first().click().catch(() => {});
await modal.locator('button', { hasText: 'Create theme' }).click();
await page.waitForURL(/\/studio\//, { timeout: 30000 });
await wait(1500);
console.log('created studio url', page.url());
const themeName = await page.locator('select').first().inputValue();
console.log('selected theme value', themeName);
await page.screenshot({ path: '.impeccable/review/qa-created.png' });

// Import package via UI
await page.goto('http://localhost:5173/packages', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Package contents', { timeout: 30000 });
await page.locator('button', { hasText: 'Import ZIP' }).click();
await wait(300);
const chooser = page.locator('input[type=file]').last();
await chooser.setInputFiles('scripts/out/neon-strike-1.0.0.zip');
await wait(1200);
console.log('import validation', await page.locator('text=Add to workspace').count());
await page.locator('button', { hasText: 'Add to workspace' }).click();
await wait(1200);
console.log('import toast', await page.locator('text=Package added').count());
await page.screenshot({ path: '.impeccable/review/qa-import.png' });

// Publish a listing through Creator Studio
await page.goto('http://localhost:5173/marketplace?theme=theme-stadium-edge', { waitUntil: 'networkidle' });
await page.waitForSelector('text=Publish a package', { timeout: 30000 });
await wait(500);
await page.locator('button', { hasText: 'Publish listing' }).click();
await wait(1500);
console.log('publish toast', await page.locator('text=Listing published').count());
await page.screenshot({ path: '.impeccable/review/qa-publish.png' });

await browser.close();
