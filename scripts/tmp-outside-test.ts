import { chromium } from 'playwright-core';

const themeUrl = 'http://127.0.0.1:8787/api/themes/theme-neon-strike';
const original = (await (await fetch(themeUrl)).json()).data;

const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION', e.message));
await page.goto('http://localhost:5173/studio/theme-neon-strike', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-element-id]', { timeout: 30000 });
await page.waitForTimeout(1200);

await page.locator('button[title="Shapes"]').click();
await page.locator('button[title="Rectangle"]').click();
const stage = page.locator('[data-canvas-bg]').first();
const sb = await stage.boundingBox();
if (!sb) throw new Error('no stage');
const cx = sb.x + sb.width / 2;
const cy = sb.y + sb.height / 2;
await page.mouse.move(cx - 100, cy - 60);
await page.mouse.down();
await page.mouse.move(cx + 100, cy + 60, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(500);

const lastRow = page.locator('[data-track-row]').last();
const clipText = await lastRow.locator('text=/\\.\\ds/').last().innerText().catch(() => 'none');
console.log('new clip duration label', clipText);
const shape = page.locator('[data-element-id]').last();
console.log('selection handles before outside click', await page.locator('[data-handle="e"]').count());

// click gray viewport outside the stage
await page.mouse.click(300, 300);
await page.waitForTimeout(300);
console.log('selection handles after viewport click', await page.locator('[data-handle="e"]').count());

// select shape again, then click timeline ruler to deselect
await page.mouse.click(cx, cy);
await page.waitForTimeout(200);
console.log('handles after reselect', await page.locator('[data-handle="e"]').count());
const ruler = page.locator('.timeline-grid').first();
const rb = await ruler.boundingBox();
if (rb) await page.mouse.click(rb.x + rb.width / 2, rb.y + rb.height / 2);
await page.waitForTimeout(300);
console.log('handles after ruler click', await page.locator('[data-handle="e"]').count());

await browser.close();
await fetch(themeUrl, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ graphics: original.graphics }) });
console.log('theme restored');
