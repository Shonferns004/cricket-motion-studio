import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import JSZip from 'jszip';
import { chromium } from 'playwright-core';
import { createClient } from '@supabase/supabase-js';

const API = 'http://127.0.0.1:8787';
const WEB = 'http://localhost:5173';
const TMP = 'C:/Users/Shon/AppData/Local/Temp/opencode/this-over-test';
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(`${TMP}/shots`, { recursive: true });
fs.mkdirSync(`${TMP}/pkg`, { recursive: true });

const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')]),
);
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const anon = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
const tag = Date.now().toString(36);
const email = `cms.thisover.${tag}@example.com`;
const password = 'StudioTest123!';
let userId = '';
let themeId = '';

async function call(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json().catch(() => null);
  return { status: res.status, payload };
}
async function tokenFor() {
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`token ${res.status} ${JSON.stringify(body)}`);
  return body.access_token;
}
function note(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}

let browser;
let server;
try {
  await call('/api/auth/register', { method: 'POST', body: { email, password, name: 'This Over Tester' } });
  const token = await tokenFor();
  userId = (await call('/api/auth/me', { token })).payload?.data?.profile?.id;
  await call('/api/auth/sync', { method: 'POST', token });
  const created = await call('/api/themes', { method: 'POST', token, body: { name: 'This over test', archetype: 'stadium' } });
  themeId = created.payload?.data?.id;
  if (!themeId) throw new Error(`theme create failed ${JSON.stringify(created.payload)}`);

  browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR', m.text()); });

  await page.goto(`${WEB}/`, { waitUntil: 'networkidle' });
  await page.locator('input[autocomplete="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.getByRole('button', { name: /New theme/ }).first().waitFor({ timeout: 20000 });
  await page.goto(`${WEB}/studio/${themeId}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Component library' }).click();
  console.log('this-over buttons:', await page.getByRole('button', { name: /This over/i }).count());
  await page.getByRole('button', { name: /This over/i }).first().click();
  await page.waitForTimeout(1200);
  console.log('element names:', await page.locator('[data-element-name]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-element-name')).slice(-12)));
  console.log('body snippet:', (await page.locator('body').innerText()).slice(0, 700).replace(/\n/g, ' | '));
  await page.screenshot({ path: `${TMP}/shots/debug-after-add.png` });
  const overElement = page.locator('[data-element-name="This over"]');
  await overElement.waitFor({ timeout: 10000 });
  note('This over can be inserted in the editor', true);
  await overElement.click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${TMP}/shots/editor-this-over.png` });
  const chips = await overElement.locator('span').count();
  note('editor shows sample chips', chips >= 4, `spans ${chips}`);

  // Export the package from the UI.
  await page.getByRole('button', { name: /^Package$/ }).click();
  await page.getByRole('button', { name: /Export package/ }).waitFor({ timeout: 20000 });
  const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
  await page.getByRole('button', { name: /Export package/ }).click();
  const download = await downloadPromise;
  const zipPath = `${TMP}/theme.zip`;
  await download.saveAs(zipPath);
  note('package exported', fs.existsSync(zipPath), `${Math.round(fs.statSync(zipPath).size / 1024)} KB`);

  const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
  const rendererJs = await zip.file('renderer/renderer.js')?.async('string');
  note('renderer includes the live this-over element', Boolean(rendererJs && rendererJs.includes("el.type === 'this-over'") && rendererJs.includes('CURRENT_VIEW.thisOver')));

  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir) continue;
    const target = path.join(TMP, 'pkg', name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, await entry.async('nodebuffer'));
  }

  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const root = path.join(TMP, 'pkg');
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (file.endsWith('/') || !fs.existsSync(file)) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(4190, '127.0.0.1', resolve));

  const renderer = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  renderer.on('pageerror', (e) => console.log('RENDERER PAGE ERROR', e.message));
  await renderer.goto('http://127.0.0.1:4190/renderer/index.html?graphic=scoreboard', { waitUntil: 'networkidle' });
  await renderer.waitForFunction(() => Boolean(window.CMS_RENDERER), { timeout: 15000 });
  await renderer.waitForTimeout(800);

  const setBalls = (balls) => renderer.evaluate((next) => {
    const base = window.CMS_RENDERER.view;
    window.CMS_RENDERER.update({ ...base, thisOver: next });
  }, balls);
  const countChips = () => renderer.locator('.cms-over-ball').count();

  await setBalls([]);
  await renderer.waitForTimeout(250);
  note('empty over hides the row', (await countChips()) === 0, `chips ${await countChips()}`);
  await renderer.screenshot({ path: `${TMP}/shots/package-0.0.png` });

  await setBalls(['1']);
  await renderer.waitForTimeout(250);
  note('one ball shows one chip', (await countChips()) === 1, `chips ${await countChips()}`);
  await renderer.screenshot({ path: `${TMP}/shots/package-1-ball.png` });

  await setBalls(['1', '4', '•', '6', 'W', 'WD']);
  await renderer.waitForTimeout(250);
  note('six balls show six chips', (await countChips()) === 6, `chips ${await countChips()}`);
  await renderer.screenshot({ path: `${TMP}/shots/package-six-balls.png` });

  await setBalls(['1', '4', '•', '6', 'W', 'WD', '2']);
  await renderer.waitForTimeout(250);
  note('row caps at max six balls', (await countChips()) === 6, `chips ${await countChips()}`);
  await renderer.screenshot({ path: `${TMP}/shots/package-seven-balls.png` });
} catch (err) {
  console.error('TEST ERROR', err);
  process.exitCode = 1;
} finally {
  console.log('cleaning up…');
  try {
    if (themeId) {
      const token = await tokenFor().catch(() => null);
      if (token) await call(`/api/themes/${themeId}`, { method: 'DELETE', token });
      await admin.from('studio_records').delete().eq('collection', 'themes').eq('id', themeId);
    }
    if (userId) {
      const owners = await admin.from('studio_records').select('id,data').eq('collection', 'themeOwners');
      for (const row of owners.data ?? []) if (row.data?.ownerId === userId) await admin.from('studio_records').delete().eq('collection', 'themeOwners').eq('id', row.id);
      await admin.from('studio_records').delete().eq('collection', 'profiles').eq('id', userId);
      const members = await admin.from('studio_records').select('id,data').eq('collection', 'themeMembers');
      for (const row of members.data ?? []) if (row.data?.userId === userId) await admin.from('studio_records').delete().eq('collection', 'themeMembers').eq('id', row.id);
      await admin.auth.admin.deleteUser(userId);
    }
    await browser?.close();
    await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
    const rows = await admin.from('studio_records').select('collection,id,data');
    const left = (rows.data ?? []).filter((row) =>
      (row.collection === 'profiles' && row.id === userId) ||
      (row.collection === 'themeOwners' && row.data?.ownerId === userId) ||
      (row.collection === 'themes' && row.id === themeId),
    );
    console.log('leftover test rows:', left.length);
  } catch (err) {
    console.error('CLEANUP ERROR', err);
  }
}
