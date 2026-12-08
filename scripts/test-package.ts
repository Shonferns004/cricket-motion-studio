import { makeStarterThemes } from '../src/domain/themes';
import { STARTER_MATCHES } from '../src/domain/match';
import { buildThemePackage, importThemePackage } from '../src/lib/packageIO';
import JSZip from 'jszip';

const theme = makeStarterThemes()[0];
const match = STARTER_MATCHES[0];
const result = await buildThemePackage(theme, match);
console.log('zip bytes', result.size);
console.log('manifest', result.manifest.id, result.manifest.version, 'components', result.manifest.components.length, 'assets', result.manifest.assets.length);
const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
const names = Object.keys(zip.files);
console.log('files', names.length);
for (const required of ['manifest.json', 'theme.json', 'renderer/index.html', 'renderer/renderer.js', 'data/sample-match.json', 'preview/cover.svg', 'graphics/scoreboard/scoreboard.json']) {
  console.log(required, names.includes(required) ? 'ok' : 'MISSING');
}
console.log('asset files', names.filter((n) => n.startsWith('assets/images/')).length);
const themeBack = JSON.parse(await zip.file('theme.json')!.async('string'));
console.log('theme', themeBack.name, themeBack.graphics.length);
const file = Object.assign(new Blob([await result.blob.arrayBuffer()], { type: 'application/zip' }), { name: result.filename });
const imported = await importThemePackage(file as File);
console.log('import ok', imported.validation.ok, 'graphics', imported.theme.graphics.length, 'errors', imported.validation.errors.length);
