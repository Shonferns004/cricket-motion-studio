import { z } from 'zod';
import type { GraphicKey, Theme } from './types';
import { GRAPHIC_KEYS } from './types';

export const MANIFEST_SCHEMA_VERSION = '1.0';

export const ManifestSchema = z.object({
  schemaVersion: z.literal(MANIFEST_SCHEMA_VERSION),
  id: z.string().min(3),
  name: z.string().min(2),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Version must be semver (x.y.z)'),
  author: z.string().min(1),
  description: z.string().min(1),
  createdWith: z.string().default('Cricket Motion Studio'),
  dimensions: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    aspect: z.string(),
  }),
  components: z.array(z.string()).min(1),
  assets: z.array(
    z.object({
      id: z.string(),
      path: z.string(),
      kind: z.string(),
      license: z.string().optional(),
    }),
  ),
  fonts: z.array(z.object({ family: z.string(), license: z.string() })),
  license: z.enum(['CC-BY-4.0', 'Commercial', 'Extended Commercial']),
  price: z.number().min(0),
  tags: z.array(z.string()),
  compatibility: z.object({
    minStudioVersion: z.string(),
    packageFormat: z.literal('cricket-theme-package'),
  }),
  preview: z.string(),
  checksum: z.string().optional(),
  createdAt: z.string().optional(),
  resolutions: z.array(z.object({ width: z.number(), height: z.number(), label: z.string() })).optional(),
  animations: z.object({ file: z.string(), graphics: z.number(), tracks: z.number(), loop: z.boolean() }).optional(),
  renderer: z.object({ entry: z.string(), standalone: z.boolean(), requirements: z.array(z.string()) }).optional(),
});

export type Manifest = z.infer<typeof ManifestSchema>;

export interface PackageCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
  level: 'error' | 'warning' | 'info';
}

export const REQUIRED_COMPONENTS: GraphicKey[] = [
  'scoreboard',
  'compact-scoreboard',
  'replay-in',
  'replay-overlay',
  'replay-out',
  'batting-summary',
  'bowling-summary',
  'player-intro',
  'team-intro',
  'team-compare',
  'playing-xi',
  'points-table',
  'toss',
  'match-result',
  'match-info',
  'event-four',
  'event-six',
  'event-wicket',
  'event-milestone',
];

export interface ValidationIssue {
  level: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  path?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  info: ValidationIssue[];
  manifest?: Manifest;
  checks?: PackageCheck[];
}

export function buildManifest(theme: Theme, sample: unknown, preview = 'preview/cover.svg'): Manifest {
  const assetIds = new Set<string>();
  theme.graphics.forEach((g) =>
    g.elements.forEach((el) => {
      if (el.src?.startsWith('data:')) assetIds.add(el.id);
    }),
  );
  const primary = theme.graphics[0];
  const width = primary?.width ?? 1920;
  const height = primary?.height ?? 1080;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const divisor = gcd(width, height) || 1;
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    id: theme.id,
    name: theme.name,
    version: theme.version,
    author: theme.author,
    description: theme.description,
    createdWith: 'Cricket Motion Studio 1.0',
    dimensions: { width, height, aspect: `${width / divisor}:${height / divisor}` },
    components: theme.graphics.map((g) => g.key),
    assets: Array.from(assetIds)
      .slice(0, 24)
      .map((id, i) => ({
        id,
        path: `assets/images/asset-${i + 1}.svg`,
        kind: 'image',
        license: 'Original — bundled with package',
      })),
    fonts: [
      { family: theme.fonts.display, license: 'Open Font License' },
      { family: theme.fonts.body, license: 'Open Font License' },
      { family: theme.fonts.numeric, license: 'Open Font License' },
    ],
    license: theme.license,
    price: theme.price,
    tags: theme.tags,
    compatibility: { minStudioVersion: '1.0.0', packageFormat: 'cricket-theme-package' },
    preview,
    checksum: undefined,
    createdAt: theme.createdAt,
    resolutions: Array.from(new Set(theme.graphics.map((graphic) => `${graphic.width}x${graphic.height}`))).map((size) => {
      const [w, h] = size.split('x').map(Number);
      return { width: w, height: h, label: `${w} × ${h}` };
    }),
    animations: {
      file: 'animations/animations.json',
      graphics: theme.graphics.length,
      tracks: theme.graphics.reduce((n, graphic) => n + graphic.animations.length, 0),
      loop: false,
    },
    renderer: {
      entry: 'renderer/index.html',
      standalone: true,
      requirements: ['Modern browser with ES2020 support', 'Transparent background', '1920 × 1080 Browser Source', 'No build step required'],
    },
  };
}

export function validateTheme(theme: Theme): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const info: ValidationIssue[] = [];

  if (!theme.name?.trim()) errors.push({ level: 'error', code: 'THEME_NAME', message: 'Theme name is required.' });
  if (!theme.graphics.length) errors.push({ level: 'error', code: 'NO_GRAPHICS', message: 'Theme has no graphics.' });
  const keys = new Set(theme.graphics.map((g) => g.key));
  REQUIRED_COMPONENTS.forEach((key) => {
    if (!keys.has(key)) warnings.push({ level: 'warning', code: 'MISSING_COMPONENT', message: `Built-in component not present: ${key}. Export will still work.`, path: `graphics/${key}` });
  });
  GRAPHIC_KEYS.forEach((key) => {
    if (!keys.has(key)) warnings.push({ level: 'warning', code: 'OPTIONAL_COMPONENT', message: `Optional component not present: ${key}.` });
  });
  theme.graphics.forEach((g) => {
    if (!g.elements.length) errors.push({ level: 'error', code: 'EMPTY_GRAPHIC', message: `${g.name} has no elements.`, path: `graphics/${g.key}` });
    const ids = new Set<string>();
    g.elements.forEach((el) => {
      if (ids.has(el.id)) errors.push({ level: 'error', code: 'DUPLICATE_ELEMENT_ID', message: `Duplicate element id in ${g.name}: ${el.id}`, path: `graphics/${g.key}` });
      ids.add(el.id);
      if (el.type === 'text' && !el.text && !el.bind) warnings.push({ level: 'warning', code: 'EMPTY_TEXT', message: `Text element "${el.name}" has no content or binding.`, path: `graphics/${g.key}/${el.id}` });
      if ((el.x < -100 || el.y < -100 || el.x + el.w > g.width + 100 || el.y + el.h > g.height + 100) && el.type !== 'group') {
        warnings.push({ level: 'warning', code: 'OUT_OF_BOUNDS', message: `${el.name} sits outside the 1920×1080 safe frame.`, path: `graphics/${g.key}/${el.id}` });
      }
    });
  });
  if (!theme.license) errors.push({ level: 'error', code: 'LICENSE', message: 'A license must be selected.' });
  if (theme.version && !/^\d+\.\d+\.\d+$/.test(theme.version)) errors.push({ level: 'error', code: 'VERSION', message: 'Version must be semver (x.y.z).' });
  if (!theme.author) warnings.push({ level: 'warning', code: 'AUTHOR', message: 'Author is empty.' });
  info.push({ level: 'info', code: 'GRAPHIC_COUNT', message: `${theme.graphics.length} graphics · ${theme.graphics.reduce((n, g) => n + g.elements.length, 0)} editable layers · ${theme.graphics.reduce((n, g) => n + g.animations.length, 0)} animation tracks.` });
  const portraitAssets = theme.graphics.some((g) =>
    g.elements.some((el) => el.src?.startsWith('data:image/') || (el.src?.includes('{') && /logo|portrait|crest/i.test(el.src))),
  );
  if (!portraitAssets) warnings.push({ level: 'warning', code: 'NO_ASSETS', message: 'No image layers or asset bindings found. Export will still work.' });

  return { ok: errors.length === 0, errors, warnings, info };
}

export function validateManifest(input: unknown): ValidationResult {
  const parsed = ManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        level: 'error',
        code: 'MANIFEST_SCHEMA',
        message: `${issue.path.join('.')}: ${issue.message}`,
      })),
      warnings: [],
      info: [],
    };
  }
  const warnings: ValidationIssue[] = [];
  const info: ValidationIssue[] = [];
  REQUIRED_COMPONENTS.forEach((key) => {
    if (!parsed.data.components.includes(key)) warnings.push({ level: 'warning', code: 'MANIFEST_COMPONENT', message: `Manifest does not list required component ${key}.` });
  });
  info.push({ level: 'info', code: 'MANIFEST_OK', message: `Manifest ${parsed.data.id}@${parsed.data.version} validated.` });
  return { ok: true, errors: [], warnings, info, manifest: parsed.data };
}

export function validationToText(result: ValidationResult): string {
  return [...result.errors, ...result.warnings, ...result.info]
    .map((i) => `${i.level.toUpperCase()} ${i.code}: ${i.message}`)
    .join('\n');
}
