import type { EntityPalette, Graphic, Paint, SceneElement } from './types';

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function parseColor(input?: string | null): RGBA | null {
  if (!input) return null;
  const value = input.trim().toLowerCase();
  if (!value || value === 'transparent' || value === 'none') return null;

  if (value.startsWith('#')) {
    const raw = value.slice(1);
    const expand = (hex: string) => hex.split('').map((c) => c + c).join('');
    const hex = raw.length === 3 || raw.length === 4 ? expand(raw) : raw;
    if (hex.length !== 6 && hex.length !== 8) return null;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    if ([r, g, b].some(Number.isNaN)) return null;
    return { r, g, b, a };
  }

  const match = value.match(/^rgba?\((.*)\)$/);
  if (!match) return null;
  const parts = match[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channel = (part: string) => {
    const n = Number.parseFloat(part);
    if (Number.isNaN(n)) return 0;
    return part.includes('%') ? Math.round((n / 100) * 255) : Math.round(n);
  };
  const r = clamp(channel(parts[0]), 0, 255);
  const g = clamp(channel(parts[1]), 0, 255);
  const b = clamp(channel(parts[2]), 0, 255);
  const a = parts[3] == null ? 1 : clamp(Number.parseFloat(parts[3]), 0, 1);
  return { r, g, b, a: Number.isNaN(a) ? 1 : a };
}

function formatColor(color: RGBA): string {
  const r = clamp(Math.round(color.r), 0, 255);
  const g = clamp(Math.round(color.g), 0, 255);
  const b = clamp(Math.round(color.b), 0, 255);
  if (color.a >= 0.999) {
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Number(color.a.toFixed(3))})`;
}

function rgbKey(color: RGBA): string {
  return `${color.r},${color.g},${color.b}`;
}

function mix(a: RGBA, b: RGBA, amount: number): RGBA {
  const t = clamp(amount, 0, 1);
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: a.a + (b.a - a.a) * t,
  };
}

function luminance(color: RGBA): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

function contrast(a: RGBA, b: RGBA): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function toHsl(color: RGBA): { h: number; s: number; l: number; a: number } {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l, a: color.a };
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / delta + 2) / 6;
  else h = ((r - g) / delta + 4) / 6;
  return { h, s, l, a: color.a };
}

function fromHsl(hsl: { h: number; s: number; l: number; a: number }): RGBA {
  const { h, s, l, a } = hsl;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v, a };
  }
  const hue = (p: number, q: number, t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue(p, q, h + 1 / 3) * 255),
    g: Math.round(hue(p, q, h) * 255),
    b: Math.round(hue(p, q, h - 1 / 3) * 255),
    a,
  };
}

function shiftLightness(color: RGBA, amount: number, direction: 1 | -1): RGBA {
  const hsl = toHsl(color);
  const next = direction === 1 ? hsl.l + (1 - hsl.l) * amount : hsl.l * (1 - amount);
  return fromHsl({ ...hsl, l: clamp(next, 0, 1) });
}

function ensureContrast(color: RGBA, background: RGBA, minimum = 3): RGBA {
  if (contrast(color, background) >= minimum) return color;
  const direction: 1 | -1 = luminance(background) < 0.45 ? 1 : -1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 14; i += 1) {
    const mid = (low + high) / 2;
    const candidate = shiftLightness(color, mid, direction);
    if (contrast(candidate, background) >= minimum) high = mid;
    else low = mid;
  }
  return shiftLightness(color, high, direction);
}

function readColor(data: unknown, path: string): RGBA | null {
  let current: unknown = data;
  for (const key of path.split('.')) {
    if (current == null || typeof current !== 'object') return null;
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === 'string' ? parseColor(current) : null;
}

/**
 * The live overlay palette follows the two teams on the card. Team A drives the
 * primary accent, team B the secondary accent, and both lightly tint the panels.
 * Colours are nudged for contrast so a white or navy kit still reads on air.
 */
export function deriveTeamPalette(base: EntityPalette, data: unknown): EntityPalette {
  const home = readColor(data, 'home.color') ?? readColor(data, 'batting.color');
  const away = readColor(data, 'away.color') ?? readColor(data, 'bowling.color');
  if (!home || !away) return base;

  const baseBg = parseColor(base.bg) ?? { r: 7, g: 11, b: 18, a: 1 };
  const baseBgAlt = parseColor(base.bgAlt) ?? baseBg;
  const homeAccent = ensureContrast(home, baseBg, 3);
  const awayAccent = ensureContrast(away, baseBg, 3);
  const nextBg = mix(baseBg, home, 0.07);
  const nextBgAlt = mix(baseBgAlt, away, 0.09);
  const lineBase = parseColor(base.line) ?? baseBg;

  return {
    ...base,
    bg: formatColor(nextBg),
    bgAlt: formatColor(nextBgAlt),
    accent: formatColor(homeAccent),
    accent2: formatColor(awayAccent),
    glow: formatColor(homeAccent),
    line: formatColor(mix(lineBase, homeAccent, 0.38)),
  };
}

function buildPaletteMap(base: EntityPalette, next: EntityPalette): Map<string, string> | null {
  const map = new Map<string, string>();
  (Object.keys(base) as Array<keyof EntityPalette>).forEach((key) => {
    const from = parseColor(base[key]);
    const to = parseColor(next[key]);
    if (!from || !to) return;
    const replacement = formatColor(to);
    if (replacement !== formatColor(from)) map.set(rgbKey(from), replacement);
  });
  return map.size ? map : null;
}

function remapColorString(value: string | undefined, map: Map<string, string>): string | undefined {
  if (!value) return value;
  const direct = parseColor(value);
  if (direct) {
    const replacement = map.get(rgbKey(direct));
    if (!replacement) return value;
    const next = parseColor(replacement);
    if (!next) return value;
    return formatColor({ ...next, a: direct.a });
  }
  return value.replace(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g, (token) => {
    const parsed = parseColor(token);
    if (!parsed) return token;
    const replacement = map.get(rgbKey(parsed));
    if (!replacement) return token;
    const next = parseColor(replacement);
    if (!next) return token;
    return formatColor({ ...next, a: parsed.a });
  });
}

function remapPaint(paint: Paint | null | undefined, map: Map<string, string>): Paint | null | undefined {
  if (!paint) return paint;
  if (paint.type === 'solid') {
    return { ...paint, color: remapColorString(paint.color, map) ?? paint.color };
  }
  return {
    ...paint,
    stops: paint.stops.map((stop) => ({ ...stop, color: remapColorString(stop.color, map) ?? stop.color })),
  };
}

function remapElement(element: SceneElement, map: Map<string, string>): SceneElement {
  if (element.dynamicColor === false) return element;
  const style = element.style;
  return {
    ...element,
    style: {
      ...style,
      fill: remapPaint(style.fill, map) ?? undefined,
      strokes: style.strokes?.map((stroke) => ({ ...stroke, color: remapColorString(stroke.color, map) ?? stroke.color })),
      shadow: style.shadow ? { ...style.shadow, color: remapColorString(style.shadow.color, map) ?? style.shadow.color } : style.shadow,
      glow: style.glow ? { ...style.glow, color: remapColorString(style.glow.color, map) ?? style.glow.color } : style.glow,
      color: remapColorString(style.color, map) ?? style.color,
      textShadow: remapColorString(style.textShadow, map) ?? style.textShadow,
    },
    children: element.children?.map((child) => remapElement(child, map)),
  };
}

/**
 * Returns the graphic with palette-derived colours swapped for the live team
 * palette. Literal colours, imagery and bindings are left untouched.
 */
export function applyTeamPalette(graphic: Graphic, base: EntityPalette, data: unknown): Graphic {
  const next = deriveTeamPalette(base, data);
  const map = buildPaletteMap(base, next);
  if (!map) return graphic;
  return {
    ...graphic,
    background: remapPaint(graphic.background, map) ?? null,
    elements: graphic.elements.map((element) => remapElement(element, map)),
  };
}
