import type {
  EntityPalette,
  PaletteSwatch,
  ReconstructionGeometry,
  ReconstructionRegion,
  ReconstructionStyle,
  ReferenceAnalysis,
  ReferenceImageRecord,
  ReferenceKind,
  ThemeFonts,
} from './types';
import { GRAPHIC_KEYS } from './types';
import { contrastRatio, isDark, mixHex, normalizeHex, planForAnalysis } from './reconstruction';

const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_FILE_BYTES = 14 * 1024 * 1024;
const MAX_EDGE = 1600;
const ANALYSIS_EDGE = 360;

const FONT_SETS: Record<ReconstructionStyle['typography'], ThemeFonts> = {
  condensed: { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Barlow Condensed' },
  geometric: { display: 'Sora', body: 'Sora', numeric: 'Sora' },
  editorial: { display: 'Cinzel', body: 'Barlow', numeric: 'Barlow Condensed' },
  technical: { display: 'Chakra Petch', body: 'Barlow', numeric: 'Chakra Petch' },
  stencil: { display: 'Anton', body: 'Barlow Condensed', numeric: 'Anton' },
};

interface ColorBucket {
  r: number;
  g: number;
  b: number;
  count: number;
}

interface DetectedMedia {
  dataUrl: string;
  width: number;
  height: number;
  mime: string;
  bytes: number;
}

export function guessKindFromFilename(name: string): ReferenceKind {
  const value = name.toLowerCase();
  const rules: Array<[RegExp, ReferenceKind]> = [
    [/score|main\s*board|lower\s*third/, 'scoreboard'],
    [/compact|mini/, 'compact-scoreboard'],
    [/replay/, 'replay'],
    [/batting|batter/, 'batting-summary'],
    [/bowling|bowler/, 'bowling-summary'],
    [/player|portrait|intro/, 'player-intro'],
    [/team\s*intro|team\s*reveal/, 'team-intro'],
    [/compare|comparison|head\s*to\s*head/, 'team-compare'],
    [/xi|lineup|line-up/, 'playing-xi'],
    [/points|table|standings/, 'points-table'],
    [/toss/, 'toss'],
    [/result|winner/, 'match-result'],
    [/info|venue|fixture/, 'match-info'],
    [/six|maximum/, 'event-six'],
    [/four|boundary/, 'event-four'],
    [/wicket|out/, 'event-wicket'],
    [/milestone|fifty|century/, 'event-milestone'],
    [/innings\s*break|break/, 'innings-break'],
    [/timeout|tactical/, 'strategic-timeout'],
  ];
  const match = rules.find(([rule]) => rule.test(value));
  return match?.[1] ?? 'unknown';
}

export function kindLabel(kind: ReferenceKind): string {
  if (kind === 'unknown') return 'Style reference only';
  return kind
    .replace(/^event-/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function prepareReference(file: File, kind: ReferenceKind): Promise<ReferenceImageRecord> {
  if (!ACCEPTED.has(file.type)) {
    throw new Error('Use a PNG, JPG, JPEG or WEBP reference image.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`Reference is ${(file.size / 1024 / 1024).toFixed(1)} MB. Keep each image under 14 MB.`);
  }
  const media = await compressImage(file);
  const id = `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    name: file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 80) || 'Reference',
    kind,
    mime: media.mime,
    dataUrl: media.dataUrl,
    width: media.width,
    height: media.height,
    bytes: media.bytes,
    createdAt: new Date().toISOString(),
  };
}

export async function analyzeReference(reference: ReferenceImageRecord, signal?: AbortSignal): Promise<ReferenceAnalysis> {
  const width = reference.width;
  const height = reference.height;
  const image = await loadImage(reference.dataUrl);
  if (signal?.aborted) throw new Error('Analysis cancelled.');
  const scale = Math.min(1, ANALYSIS_EDGE / Math.max(width, height));
  const w = Math.max(48, Math.round(width * scale));
  const h = Math.max(32, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot read pixels from the reference image.');
  context.clearRect(0, 0, w, h);
  context.drawImage(image, 0, 0, w, h);
  const pixels = context.getImageData(0, 0, w, h).data;

  const buckets = new Map<number, ColorBucket>();
  let transparent = 0;
  let total = 0;
  const border = new Map<number, number>();
  const borderWidth = Math.max(2, Math.round(Math.min(w, h) * 0.035));

  const addBucket = (map: Map<number, ColorBucket>, r: number, g: number, b: number) => {
    const qr = r & 0xf8;
    const qg = g & 0xf8;
    const qb = b & 0xf8;
    const key = (qr << 16) | (qg << 8) | qb;
    const bucket = map.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count += 1;
    } else {
      map.set(key, { r, g, b, count: 1 });
    }
  };

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const index = (y * w + x) * 4;
      const a = pixels[index + 3];
      total += 1;
      if (a < 24) {
        transparent += 1;
        continue;
      }
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];
      addBucket(buckets, r, g, b);
      if (x < borderWidth || y < borderWidth || x >= w - borderWidth || y >= h - borderWidth) {
        const qr = r & 0xf8;
        const qg = g & 0xf8;
        const qb = b & 0xf8;
        const key = (qr << 16) | (qg << 8) | qb;
        border.set(key, (border.get(key) ?? 0) + 1);
      }
    }
  }

  const colors = Array.from(buckets.values())
    .map((bucket) => ({
      color: normalizeHex(`#${[bucket.r, bucket.g, bucket.b].map((v) => Math.round(v / bucket.count).toString(16).padStart(2, '0')).join('')}`),
      population: bucket.count / Math.max(1, total - transparent),
    }))
    .sort((a, b) => b.population - a.population);

  const borderColors = Array.from(border.entries())
    .map(([key, count]) => ({
      color: normalizeHex(`#${[(key >> 16) & 255, (key >> 8) & 255, key & 255].map((v) => v.toString(16).padStart(2, '0')).join('')}`),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const transparentRatio = transparent / Math.max(1, total);
  const backgroundSource = borderColors[0]?.color ?? colors[0]?.color ?? '#090d14';
  const background = transparentRatio > 0.34 ? mixHex(colors[0]?.color ?? '#090d14', '#000000', 0.35) : backgroundSource;
  const accents = colors
    .filter((entry) => {
      const hsl = rgbToHsl(entry.color);
      return hsl.s > 0.42 && hsl.l > 0.24 && hsl.l < 0.92 && colorDistance(entry.color, background) > 55;
    })
    .sort((a, b) => {
      const ah = rgbToHsl(a.color);
      const bh = rgbToHsl(b.color);
      // Vivid signal colours should beat large areas of dark stadium turf.
      return (bh.s ** 1.7) * (0.04 + b.population) ** 0.32 - (ah.s ** 1.7) * (0.04 + a.population) ** 0.32;
    });
  const accent = accents[0]?.color ?? '#ff5c35';
  const accentHue = rgbToHsl(accent).h;
  const accent2 =
    accents.find((entry) => {
      const hue = rgbToHsl(entry.color).h;
      const hueDistance = Math.min(Math.abs(hue - accentHue), 360 - Math.abs(hue - accentHue));
      return hueDistance > 42 && colorDistance(entry.color, accent) > 60;
    })?.color ?? mixHex(accent, '#ffffff', 0.24);
  const darkBackground = isDark(background);
  const ink = pickInk(colors, background, darkBackground);
  const muted = mixHex(background, ink, darkBackground ? 0.56 : 0.48);
  const palette: EntityPalette = {
    bg: background,
    bgAlt: mixHex(background, darkBackground ? '#ffffff' : '#000000', darkBackground ? 0.075 : 0.065),
    ink,
    muted,
    accent,
    accent2,
    line: mixHex(background, ink, 0.2),
    glow: accent,
  };
  if (contrastRatio(palette.ink, palette.bg) < 4.5) palette.ink = darkBackground ? '#f7fbff' : '#11161f';

  const swatches: PaletteSwatch[] = [
    { color: palette.bg, population: colors[0]?.population ?? 0, role: 'Background' },
    { color: palette.accent, population: accents[0]?.population ?? 0, role: 'Accent' },
    { color: palette.accent2, population: accents[1]?.population ?? 0, role: 'Secondary' },
    { color: palette.ink, population: 0, role: 'Ink' },
    { color: palette.muted, population: 0, role: 'Muted' },
    ...colors.slice(0, 5).map((entry) => ({ color: entry.color, population: entry.population })),
  ].filter((entry, index, list) => list.findIndex((other) => other.color === entry.color) === index);

  const style = inferStyle(colors, background, accent, transparentRatio);
  const regions = detectRegions(pixels, w, h, palette, style, reference.kind);
  const panelColor = regions.find((region) => region.type === 'panel')?.color;
  if (panelColor && colorDistance(panelColor, palette.bg) > 14) {
    palette.bgAlt = panelColor;
    palette.line = mixHex(palette.bgAlt, palette.ink, 0.24);
  }
  const fonts = FONT_SETS[style.typography];
  const components: string[] = [];
  const inferred = [
    `Palette sampled from ${Math.round((1 - transparentRatio) * 100)}% opaque pixels in the reference.`,
    `Typography direction inferred as ${style.typography}; final family is a safe studio font pairing.`,
    `Geometry uses detected content bounds and a ${style.density} density model.`,
    'Text content remains data-bound unless a vision provider extracts it.',
  ];
  if (transparentRatio > 0.1) inferred.push(`Reference includes transparent regions (${Math.round(transparentRatio * 100)}%); the reconstruction uses a transparent canvas.`);
  const notes = [
    'Local reconstruction is deterministic and offline. It analyses colour, luminance and layout energy rather than hallucinating copy.',
    style.hasPhoto ? 'A high-detail image region was detected; logos and portraits are preserved as replaceable image layers.' : 'No dominant photographic region was detected.',
  ];
  const confidence = Math.max(
    0.44,
    Math.min(
      0.87,
      0.5 +
        Math.min(0.16, colors.length / 60) +
        (regions.some((region) => region.type === 'panel') ? 0.1 : 0) +
        (accents.length >= 2 ? 0.05 : 0) +
        (transparentRatio > 0.3 ? -0.12 : 0),
    ),
  );
  const base: Omit<ReferenceAnalysis, 'plan'> = {
    id: `analysis-${reference.id}`,
    referenceId: reference.id,
    kind: reference.kind,
    width,
    height,
    palette,
    swatches,
    fonts,
    style,
    regions,
    components,
    inferred,
    confidence,
    provider: 'heuristic',
    notes,
  };
  const analysis = planForAnalysis(base, reference);
  analysis.components = analysis.plan.components;
  return analysis;
}

function inferStyle(colors: Array<{ color: string; population: number }>, background: string, accent: string, transparent: number): ReconstructionStyle {
  const backgroundHsl = rgbToHsl(background);
  const accentHsl = rgbToHsl(accent);
  const uniqueRatio = colors.slice(0, 12).reduce((sum, entry) => sum + entry.population, 0);
  const hasGradient = uniqueRatio < 0.7;
  const hasPhoto = colors.length > 38 && colors.slice(0, 8).reduce((sum, entry) => sum + entry.population, 0) < 0.46;
  const typography: ReconstructionStyle['typography'] =
    accentHsl.h > 28 && accentHsl.h < 55
      ? 'editorial'
      : accentHsl.h > 165 && accentHsl.h < 215
        ? 'technical'
        : backgroundHsl.l < 0.14 && accentHsl.s > 0.65
          ? 'stencil'
          : accentHsl.h > 255 && accentHsl.h < 320
            ? 'geometric'
            : 'condensed';
  return {
    background: transparent > 0.34 ? 'transparent' : isDark(background) ? 'dark' : 'light',
    cornerStyle: typography === 'technical' ? 'pill' : typography === 'stencil' ? 'sharp' : 'soft',
    density: colors.length > 44 ? 'compact' : colors.length < 18 ? 'spacious' : 'balanced',
    alignment: 'center',
    typography,
    hasGradient,
    hasPhoto,
    accentBars: 1,
  };
}

function pickInk(colors: Array<{ color: string; population: number }>, background: string, dark: boolean): string {
  const candidates = colors
    .slice(0, 20)
    .filter((entry) => colorDistance(entry.color, background) > 60)
    .sort((a, b) => contrastRatio(b.color, background) - contrastRatio(a.color, background));
  const chosen = candidates[0]?.color ?? (dark ? '#f7fbff' : '#11161f');
  if (contrastRatio(chosen, background) >= 4.5) return chosen;
  return dark ? '#f7fbff' : '#11161f';
}

function detectRegions(pixels: Uint8ClampedArray, w: number, h: number, palette: EntityPalette, style: ReconstructionStyle, kind: ReferenceKind): ReconstructionRegion[] {
  const cols = 40;
  const rows = 24;
  const cellW = w / cols;
  const cellH = h / rows;
  const energy: number[] = [];
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      let sum = 0;
      let count = 0;
      const x0 = Math.floor(gx * cellW);
      const x1 = Math.min(w, Math.ceil((gx + 1) * cellW));
      const y0 = Math.floor(gy * cellH);
      const y1 = Math.min(h, Math.ceil((gy + 1) * cellH));
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const index = (y * w + x) * 4;
          if (pixels[index + 3] < 24) continue;
          const color = normalizeHex(`#${[pixels[index], pixels[index + 1], pixels[index + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
          const hsl = rgbToHsl(color);
          sum += colorDistance(color, palette.bg) * (1 + hsl.s * 1.4);
          count += 1;
        }
      }
      energy.push(count ? sum / count : 0);
    }
  }
  const sorted = [...energy].sort((a, b) => a - b);
  const threshold = Math.max(16, sorted[Math.floor(sorted.length * 0.55)] ?? 22);
  let minX = cols;
  let maxX = 0;
  let minY = rows;
  let maxY = 0;
  let active = 0;
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      if (energy[gy * cols + gx] < threshold) continue;
      active += 1;
      minX = Math.min(minX, gx);
      maxX = Math.max(maxX, gx);
      minY = Math.min(minY, gy);
      maxY = Math.max(maxY, gy);
    }
  }
  const overlayKinds = new Set<ReferenceKind>(['scoreboard', 'compact-scoreboard', 'batting-summary', 'bowling-summary', 'playing-xi']);
  const overlay = overlayKinds.has(kind);
  const fullScreen = minX <= 1 && maxX >= cols - 2 && minY <= 1 && maxY >= rows - 2;
  if (active < 10) {
    minX = Math.floor(cols * 0.08);
    maxX = Math.ceil(cols * 0.92);
    minY = Math.floor(rows * 0.45);
    maxY = Math.ceil(rows * 0.82);
  }
  const panel = {
    x: minX / cols,
    y: minY / rows,
    w: Math.max(0.12, (maxX - minX + 1) / cols),
    h: Math.max(0.06, (maxY - minY + 1) / rows),
  };
  if (overlay) {
    // Scoreboard and summary references are usually a bar or card over a live
    // stadium scene. Find the densest horizontal band in the lower half instead
    // of treating the whole photograph as the graphic.
    const rowScores: number[] = [];
    for (let gy = 0; gy < rows; gy += 1) {
      let sum = 0;
      for (let gx = 0; gx < cols; gx += 1) sum += energy[gy * cols + gx];
      rowScores.push(sum / cols);
    }
    const searchStart = kind === 'scoreboard' || kind === 'compact-scoreboard' || kind === 'playing-xi' ? Math.floor(rows * 0.45) : Math.floor(rows * 0.3);
    let peakRow = searchStart;
    for (let gy = searchStart; gy < rows; gy += 1) {
      if (rowScores[gy] > rowScores[peakRow]) peakRow = gy;
    }
    const thresholdRow = rowScores[peakRow] * 0.56;
    let bandStart = peakRow;
    let bandEnd = peakRow;
    while (bandStart > searchStart && rowScores[bandStart - 1] >= thresholdRow) bandStart -= 1;
    while (bandEnd < rows - 1 && rowScores[bandEnd + 1] >= thresholdRow) bandEnd += 1;
    if (bandEnd - bandStart >= 2) {
      const bandMinX = new Set<number>();
      for (let gy = bandStart; gy <= bandEnd; gy += 1) {
        for (let gx = 0; gx < cols; gx += 1) {
          if (energy[gy * cols + gx] >= threshold * 0.72) bandMinX.add(gx);
        }
      }
      const indices = Array.from(bandMinX).sort((a, b) => a - b);
      const left = indices.length ? indices[0] : Math.floor(cols * 0.04);
      const right = indices.length ? indices[indices.length - 1] : Math.ceil(cols * 0.96);
      panel.x = Math.max(0, (left - 1) / cols);
      panel.w = Math.min(1 - panel.x, Math.max(0.12, (right - left + 3) / cols));
      panel.y = Math.max(0, (bandStart - 1) / rows);
      panel.h = Math.min(0.34, Math.max(0.07, (bandEnd - bandStart + 3) / rows));
    } else {
      panel.x = 0.04;
      panel.y = kind === 'scoreboard' ? 0.68 : 0.5;
      panel.w = 0.92;
      panel.h = kind === 'scoreboard' ? 0.24 : 0.3;
    }
  } else if (fullScreen) {
    panel.x = 0.02;
    panel.y = 0.06;
    panel.w = 0.96;
    panel.h = 0.88;
  }

  const region = (id: string, name: string, type: ReconstructionRegion['type'], x: number, y: number, wd: number, ht: number, confidence: number, inferred = true, color?: string): ReconstructionRegion => ({
    id,
    name,
    type,
    x: clamp01(x),
    y: clamp01(y),
    w: clamp01(wd),
    h: clamp01(ht),
    color,
    confidence,
    inferred,
  });

  const panelSample = sampleRegionColor(pixels, w, h, panel.x, panel.y, panel.w, panel.h);
  const regions: ReconstructionRegion[] = [
    region('region-background', 'Reference background', 'background', 0, 0, 1, 1, 1, style.background === 'transparent'),
    region('region-panel', fullScreen && !overlay ? 'Full-screen stage' : 'Primary panel', 'panel', panel.x, panel.y, panel.w, panel.h, 0.72, true, panelSample),
  ];

  const yBand = panel.y + panel.h * 0.08;
  const bandH = Math.max(0.035, panel.h * 0.065);
  const accentRegions = findAccentBands(pixels, w, h, panel, palette);
  accentRegions.forEach((band, index) => {
    regions.push(region(`region-accent-${index + 1}`, index === 0 ? 'Primary accent rule' : 'Secondary accent rule', 'accent', panel.x, band.y, panel.w, band.h, band.confidence, true, band.color));
  });

  [0, 1, 2].forEach((index) => {
    const width = panel.w / 3;
    const sample = sampleRegionColor(pixels, w, h, panel.x + index * width, panel.y + panel.h * 0.2, width, panel.h * 0.6);
    regions.push(region(`region-section-${index + 1}`, index === 0 ? 'Left team section' : index === 1 ? 'Centre information' : 'Right team section', 'section', panel.x + index * width, panel.y, width, panel.h, 0.58, true, sample));
  });

  const textRegions = [
    ['Headline band', panel.y + panel.h * 0.18, panel.h * 0.16],
    ['Score band', panel.y + panel.h * 0.38, panel.h * 0.25],
    ['Metadata band', panel.y + panel.h * 0.72, panel.h * 0.12],
  ];
  textRegions.forEach(([name, y, height], index) => {
    regions.push(region(`region-text-${index + 1}`, String(name), 'text', panel.x + panel.w * 0.08, Number(y), panel.w * 0.56, Number(height), 0.45, true, palette.ink));
  });

  if (style.hasPhoto) {
    const side = detectPhotoSide(pixels, w, h, panel, palette);
    regions.push(region('region-image-1', side === 'left' ? 'Portrait / logo region (left)' : 'Portrait / logo region (right)', 'image', side === 'left' ? panel.x : panel.x + panel.w * 0.62, panel.y, panel.w * 0.38, panel.h, 0.52, true));
  }
  if (kind !== 'unknown' && String(kind).startsWith('event-')) {
    regions.push(region('region-title', 'Event title block', 'text', panel.x + panel.w * 0.05, panel.y + panel.h * 0.22, panel.w * 0.92, panel.h * 0.5, 0.6, true, palette.accent));
  }
  return regions;
}

function findAccentBands(pixels: Uint8ClampedArray, w: number, h: number, panel: { x: number; y: number; w: number; h: number }, palette: EntityPalette) {
  const start = Math.max(0, Math.round(panel.y * h));
  const end = Math.min(h, Math.round((panel.y + panel.h) * h));
  const rows: Array<{ y: number; color: string; confidence: number }> = [];
  const step = Math.max(1, Math.round(h / 220));
  for (let y = start; y < end; y += step) {
    const counts = new Map<string, number>();
    let saturated = 0;
    let total = 0;
    for (let x = Math.round(panel.x * w); x < Math.round((panel.x + panel.w) * w); x += 3) {
      const index = (y * w + x) * 4;
      if (pixels[index + 3] < 24) continue;
      const color = normalizeHex(`#${[pixels[index], pixels[index + 1], pixels[index + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      const hsl = rgbToHsl(color);
      total += 1;
      if (hsl.s > 0.38 && colorDistance(color, palette.bg) > 35) {
        saturated += 1;
        counts.set(color, (counts.get(color) ?? 0) + 1);
      }
    }
    if (total && saturated / total > 0.45) {
      const color = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? palette.accent;
      rows.push({ y: y / h, color, confidence: Math.min(0.9, 0.5 + (saturated / total) * 0.4) });
    }
  }
  const picked: Array<{ y: number; h: number; color: string; confidence: number }> = [];
  rows.forEach((row) => {
    const prior = picked[picked.length - 1];
    if (prior && Math.abs(prior.y + prior.h - row.y) < 0.012) {
      prior.h += Math.min(0.015, Math.max(0.004, 1 / h));
      prior.confidence = Math.max(prior.confidence, row.confidence);
    } else {
      picked.push({ y: row.y, h: Math.max(0.006, 4 / h), color: row.color, confidence: row.confidence });
    }
  });
  return picked.sort((a, b) => b.confidence - a.confidence).slice(0, 2);
}

function detectPhotoSide(pixels: Uint8ClampedArray, w: number, h: number, panel: { x: number; y: number; w: number; h: number }, palette: EntityPalette) {
  const centers: Array<{ side: 'left' | 'right'; value: number }> = [];
  (['left', 'right'] as const).forEach((side) => {
    const x = Math.round((side === 'left' ? panel.x : panel.x + panel.w * 0.64) * w);
    const width = Math.round(panel.w * w * 0.36);
    const y = Math.round(panel.y * h);
    const height = Math.round(panel.h * h);
    let sum = 0;
    let count = 0;
    for (let py = y; py < Math.min(h, y + height); py += 3) {
      for (let px = x; px < Math.min(w, x + width); px += 3) {
        const index = (py * w + px) * 4;
        if (pixels[index + 3] < 24) continue;
        const color = normalizeHex(`#${[pixels[index], pixels[index + 1], pixels[index + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
        sum += colorDistance(color, palette.bg);
        count += 1;
      }
    }
    centers.push({ side, value: count ? sum / count : 0 });
  });
  return centers[0].value >= centers[1].value ? 'left' : 'right';
}

function sampleRegionColor(pixels: Uint8ClampedArray, w: number, h: number, x: number, y: number, width: number, height: number): string {
  const startX = Math.max(0, Math.round(x * w));
  const endX = Math.min(w, Math.round((x + width) * w));
  const startY = Math.max(0, Math.round(y * h));
  const endY = Math.min(h, Math.round((y + height) * h));
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let py = startY; py < endY; py += 3) {
    for (let px = startX; px < endX; px += 3) {
      const index = (py * w + px) * 4;
      if (pixels[index + 3] < 24) continue;
      r += pixels[index];
      g += pixels[index + 1];
      b += pixels[index + 2];
      count += 1;
    }
  }
  return count ? normalizeHex(`#${[r / count, g / count, b / count].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`) : '#000000';
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function rgbToHsl(hex: string): { h: number; s: number; l: number } {
  const value = normalizeHex(hex).slice(1);
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s, l };
}

function colorDistance(a: string, b: string): number {
  const ar = parseInt(normalizeHex(a).slice(1, 3), 16);
  const ag = parseInt(normalizeHex(a).slice(3, 5), 16);
  const ab = parseInt(normalizeHex(a).slice(5, 7), 16);
  const br = parseInt(normalizeHex(b).slice(1, 3), 16);
  const bg = parseInt(normalizeHex(b).slice(3, 5), 16);
  const bb = parseInt(normalizeHex(b).slice(5, 7), 16);
  return Math.sqrt((ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2);
}

async function compressImage(file: File): Promise<DetectedMedia> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot prepare the reference image.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/webp', 0.84);
    if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
    const payload = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return { dataUrl, width, height, mime, bytes: Math.round((payload.length * 3) / 4) };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The reference image could not be decoded.'));
    image.src = src;
  });
}

export async function cropReferenceToCanvas(
  reference: ReferenceImageRecord,
  geometry: ReconstructionGeometry,
  width = 1920,
  height = 1080,
): Promise<{ dataUrl: string; aspect: number }> {
  const image = await loadImage(reference.dataUrl);
  const sx = Math.max(0, geometry.x * reference.width);
  const sy = Math.max(0, geometry.y * reference.height);
  const sw = Math.max(1, geometry.w * reference.width);
  const sh = Math.max(1, geometry.h * reference.height);
  const sourceAspect = sw / sh;
  const boxW = geometry.w * width;
  const boxH = geometry.h * height;
  let drawW = boxW;
  let drawH = drawW / sourceAspect;
  if (drawH > boxH) {
    drawH = boxH;
    drawW = drawH * sourceAspect;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot crop the reference ticker.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    sx,
    sy,
    sw,
    sh,
    geometry.x * width + (boxW - drawW) / 2,
    geometry.y * height + (boxH - drawH) / 2,
    drawW,
    drawH,
  );
  return { dataUrl: canvas.toDataURL('image/png'), aspect: sourceAspect };
}
