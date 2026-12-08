import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:5173/match', { waitUntil: 'networkidle' });
await p.waitForTimeout(1000);
const info = await p.evaluate(() => Array.from(document.querySelectorAll('select')).slice(0,2).map((s) => { const c = getComputedStyle(s); return { value: s.value, bg: c.backgroundColor, color: c.color, border: c.borderColor, cls: s.className }; }));
console.log(JSON.stringify(info, null, 2));
await b.close();
