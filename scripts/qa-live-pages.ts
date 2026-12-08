import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const output = await context.newPage();
await output.goto('http://localhost:5173/output/theme-neon-strike?backdrop=1', { waitUntil: 'networkidle' });
await output.waitForTimeout(1200);
const control = await context.newPage();
await control.goto('http://localhost:5173/match', { waitUntil: 'networkidle' });
await control.waitForSelector('text=Program monitor', { timeout: 30000 });
await control.waitForTimeout(1000);
const six = control.locator('button', { hasText: /^SIX$/ }).first();
await six.click();
await output.waitForTimeout(1400);
const outText = await output.locator('body').innerText();
console.log('output contains SIX', outText.includes('SIX'), 'contains player', outText.includes('O’Connor') || outText.includes("O'Connor"));
// score a six via the ball row, which should update data and fire an event
const ball6 = control.locator('div.border-t button', { hasText: /^6$/ }).first();
if (await ball6.count()) { await ball6.click(); }
await output.waitForTimeout(1500);
const outText2 = await output.locator('body').innerText();
console.log('output after ball', outText2.replace(/\s+/g, ' ').slice(0, 160));
// hide graphics from control
await control.locator('button', { hasText: 'Hide graphics' }).first().click();
await output.waitForTimeout(500);
console.log('output clean feed', (await output.locator('body').innerText()).includes('CLEAN') || (await output.locator('body').innerText()).trim() === '');
await browser.close();
