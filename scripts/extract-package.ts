import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { makeStarterThemes } from '../src/domain/themes';
import { STARTER_MATCHES } from '../src/domain/match';
import { buildThemePackage } from '../src/lib/packageIO';

const theme = makeStarterThemes()[0];
const match = STARTER_MATCHES[0];
const result = await buildThemePackage(theme, match);
const outDir = path.resolve('scripts/out');
fs.mkdirSync(outDir, { recursive: true });
const zipPath = path.join(outDir, result.filename);
fs.writeFileSync(zipPath, Buffer.from(await result.blob.arrayBuffer()));
const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
const extract = path.join(outDir, 'neon-package');
fs.rmSync(extract, { recursive: true, force: true });
for (const [name, file] of Object.entries(zip.files)) {
  const target = path.join(extract, name);
  if (file.dir) {
    fs.mkdirSync(target, { recursive: true });
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, await file.async('nodebuffer'));
  }
}
console.log(zipPath, result.size);
console.log(path.join(extract, 'renderer', 'index.html'));
