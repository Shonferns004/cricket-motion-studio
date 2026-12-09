import type { ElementStyle, SceneElement, Theme } from '@/domain/types';
import {
  beginGraphic,
  circle,
  ellipse,
  line,
  polygon,
  rect,
  solid,
  text,
  triangle,
  uid,
} from '@/domain/scene';

/** Shapes and text that can be created from a pasted spec. */
export type ElementSpecKind =
  | 'text'
  | 'rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'line'
  | 'polygon'
  | 'diamond'
  | 'star'
  | 'arrow';

export interface ParsedElementSpec {
  element?: SceneElement;
  typeLabel?: string;
  error?: string;
}

const TYPE_MAP: Record<string, ElementSpecKind> = {
  text: 'text',
  type: 'text',
  label: 'text',
  copy: 'text',
  rectangle: 'rect',
  rect: 'rect',
  box: 'rect',
  square: 'rect',
  panel: 'rect',
  circle: 'circle',
  dot: 'circle',
  round: 'circle',
  ellipse: 'ellipse',
  oval: 'ellipse',
  triangle: 'triangle',
  line: 'line',
  divider: 'line',
  rule: 'line',
  polygon: 'polygon',
  pentagon: 'polygon',
  hexagon: 'polygon',
  diamond: 'diamond',
  star: 'star',
  arrow: 'arrow',
};

const TYPE_LABEL: Record<ElementSpecKind, string> = {
  text: 'Text',
  rect: 'Rectangle',
  circle: 'Circle',
  ellipse: 'Ellipse',
  triangle: 'Triangle',
  line: 'Line',
  polygon: 'Polygon',
  diamond: 'Diamond',
  star: 'Star',
  arrow: 'Arrow',
};

const CLIP_PATHS: Partial<Record<ElementSpecKind, string>> = {
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
  star: 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
  arrow: 'polygon(0 34%, 68% 34%, 68% 0, 100% 50%, 68% 100%, 68% 66%, 0 66%)',
};

const COLOR_RE = /(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|transparent|none)/i;
const KEY_LINE =
  /^(?:X|Y|W|H|Text|Fill|Colou?r|Background|Clip(?:[-\s]*path)?|Shadow(?:\s+(?:x|y|offset\s*x|offset\s*y|blur|spread|colou?r))?|Stroke(?:\s+(?:color|width))?|Radius|Rotation|Opacity|Font|Size|Weight|Align|Line\s*height|Points|Sides)\b/i;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function classifyType(raw: string): ElementSpecKind | null {
  const key = raw.trim().toLowerCase().replace(/[.!;,]+$/, '').trim();
  return TYPE_MAP[key] ?? null;
}

function colorFrom(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = value.match(COLOR_RE);
  return match ? match[1] : undefined;
}

function normalizeFill(color: string | undefined): string {
  if (!color) return '';
  return /^none$/i.test(color) ? 'transparent' : color;
}

export function parseElementSpec(source: string, theme: Theme): ParsedElementSpec {
  const input = source.replace(/\r\n?/g, '\n').trim();
  if (!input) return { error: 'Paste an element spec first.' };

  const lines = input.split('\n').map((row) => row.trim()).filter(Boolean);

  let headerIndex = -1;
  let kind: ElementSpecKind | null = null;
  let name = 'Element';
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^(.+?)\s*(?:—|–|-|:)\s*(.+)$/);
    if (!match) continue;
    const parsed = classifyType(match[2]);
    if (!parsed) continue;
    headerIndex = index;
    kind = parsed;
    name = match[1].trim().replace(/[.!;,]+$/, '') || 'Element';
    break;
  }

  if (!kind) {
    return {
      error: 'Could not read the name and type. Start with a line like “Slash — Text” or “Panel — Rectangle”.',
    };
  }

  const numberFor = (label: string): number | undefined => {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${label}\\s*[:=]\\s*(-?\\d+(?:\\.\\d+)?)`, 'i');
    const match = input.match(pattern);
    return match ? Number(match[1]) : undefined;
  };

  const findLine = (pattern: RegExp): string | undefined => {
    for (let index = 0; index < lines.length; index += 1) {
      if (index === headerIndex) continue;
      const match = lines[index].match(pattern);
      if (match) return match[1].trim();
    }
    return undefined;
  };

  const valueFor = (label: string): string | undefined =>
    findLine(new RegExp(`^\\s*${label}\\b\\s*[:=]?\\s*(.+)$`, 'i'));

  const x = numberFor('X') ?? 0;
  const y = numberFor('Y') ?? 0;
  const w = numberFor('W') ?? (kind === 'text' ? 300 : kind === 'circle' ? 100 : kind === 'line' ? 400 : 300);
  const h = numberFor('H') ?? (kind === 'text' ? 60 : kind === 'circle' ? w : kind === 'line' ? 2 : 200);
  const radius = numberFor('Radius');
  const rotation = numberFor('Rotation') ?? 0;
  const opacity = clamp(numberFor('Opacity') ?? 1, 0, 1);

  const content = valueFor('Text');
  if (kind === 'text' && content === undefined) {
    return { error: 'Add a “Text:” line for a text element.' };
  }

  const fillValue = valueFor('Fill') ?? valueFor('Colour') ?? valueFor('Color') ?? valueFor('Background');
  const fillColor = colorFrom(fillValue);

  const strokeValue = valueFor('Stroke');
  let strokeColor = colorFrom(strokeValue) ?? colorFrom(valueFor('Stroke color'));
  let strokeWidth = 1;
  if (strokeValue) {
    const numeric = strokeValue.replace(COLOR_RE, '').match(/-?\d+(?:\.\d+)?/);
    if (numeric) strokeWidth = Math.max(0.5, Number(numeric[0]));
  }
  const explicitStrokeWidth = valueFor('Stroke width');
  if (explicitStrokeWidth) {
    const numeric = explicitStrokeWidth.match(/-?\d+(?:\.\d+)?/);
    if (numeric) strokeWidth = Math.max(0.5, Number(numeric[0]));
  }
  const strokes = strokeColor
    ? [{ id: uid('stroke'), color: strokeColor, width: strokeWidth }]
    : undefined;

  const clipRaw = findLine(/^\s*Clip(?:[-\s]*path)?\b\s*[:=]?\s*(.+)$/i);
  const clipPath = clipRaw ? clipRaw.trim().replace(/\.\s*$/, '') : undefined;

  let shadow: ElementStyle['shadow'];
  const shadowRaw = findLine(/^\s*Shadow\b\s*[:=]?\s*(.+)$/i);
  if (shadowRaw) {
    const shadowNumber = (label: string, fallback: number) => {
      const match = shadowRaw.match(new RegExp(`(?:^|[^a-z0-9])${label}\\s*[:=]?\\s*(-?\\d+(?:\\.\\d+)?)`, 'i'));
      return match ? Number(match[1]) : fallback;
    };
    shadow = {
      x: shadowNumber('X', 0),
      y: shadowNumber('Y', 0),
      blur: shadowNumber('blur', 0),
      spread: shadowNumber('spread', 0),
      color: colorFrom(shadowRaw) ?? 'rgba(0,0,0,0.28)',
    };
  }

  let family: string | undefined;
  let size = numberFor('Size');
  let weight = numberFor('Weight');
  let align: 'left' | 'center' | 'right' | undefined;
  let styleColor: string | undefined;

  const explicitFont = valueFor('Font');
  if (explicitFont) family = explicitFont;
  const explicitAlign = valueFor('Align');
  if (explicitAlign && /^(left|center|right)$/i.test(explicitAlign)) {
    align = explicitAlign.toLowerCase() as 'left' | 'center' | 'right';
  }

  const styleLine = lines.find((row, index) => index !== headerIndex && !KEY_LINE.test(row));
  if (styleLine) {
    const parts = styleLine.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1) {
      for (const part of parts) {
        const lower = part.toLowerCase();
        const alignMatch = lower.match(/\balign\s+(left|center|right)\b/);
        if (alignMatch) {
          align = alignMatch[1] as 'left' | 'center' | 'right';
          continue;
        }
        if (/^(left|center|right)$/.test(lower)) {
          align = lower as 'left' | 'center' | 'right';
          continue;
        }
        if (/^(uppercase|italic|none)$/.test(lower)) continue;
        const partColor = colorFrom(part);
        if (partColor) {
          styleColor = partColor;
          continue;
        }
        if (/^-?\d+(?:\.\d+)?$/.test(part)) {
          const numeric = Number(part);
          if (size === undefined && numeric >= 4) size = numeric;
          else if (weight === undefined && numeric >= 100 && numeric <= 950) weight = numeric;
          continue;
        }
        if (!family) family = part;
      }
    } else {
      const raw = parts[0];
      const alignMatch = raw.match(/\balign\s+(left|center|right)\b/i);
      if (alignMatch) align = alignMatch[1].toLowerCase() as 'left' | 'center' | 'right';
      const rawColor = colorFrom(raw);
      if (rawColor) styleColor = rawColor;
      const withoutColor = raw.replace(COLOR_RE, ' ');
      const withoutAlign = withoutColor.replace(/\balign\s+(left|center|right)\b/gi, ' ');
      const numbers = (withoutAlign.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      for (const numeric of numbers) {
        if (size === undefined && numeric >= 4) size = numeric;
        else if (weight === undefined && numeric >= 100 && numeric <= 950) weight = numeric;
      }
      const cleaned = withoutAlign.replace(/-?\d+(?:\.\d+)?/g, ' ').replace(/\s+/g, ' ').trim();
      if (cleaned && !family) family = cleaned;
    }
  }

  beginGraphic(`cmp-${Math.random().toString(36).slice(2, 7)}`);

  if (kind === 'text') {
    const element = text(name, x, y, w, h, content ?? '', {
      family: family ?? theme.fonts.body,
      size: size ?? 24,
      weight: weight ?? 500,
      color: styleColor ?? colorFrom(valueFor('Colour')) ?? colorFrom(valueFor('Color')) ?? theme.palette.ink,
      align: align ?? 'left',
      lineHeight: 1,
      uppercase: false,
      rotation,
      opacity,
      style: {
        ...(fillColor ? { fill: solid(normalizeFill(fillColor)) } : {}),
        ...(clipPath ? { clipPath } : {}),
        ...(shadow ? { shadow } : {}),
      },
    });
    return { element, typeLabel: TYPE_LABEL[kind] };
  }

  const paint = solid(normalizeFill(fillColor) || theme.palette.accent);
  const shapeStyle: ElementStyle = {};
  if (strokes) shapeStyle.strokes = strokes;
  if (radius !== undefined) {
    const corner = Math.max(0, radius);
    shapeStyle.radii = [corner, corner, corner, corner];
  }
  if (shadow) shapeStyle.shadow = shadow;
  if (clipPath) shapeStyle.clipPath = clipPath;

  let element: SceneElement;
  switch (kind) {
    case 'circle': {
      const explicitWidth = numberFor('W');
      const explicitHeight = numberFor('H');
      if (explicitWidth !== undefined && explicitHeight !== undefined && explicitWidth !== explicitHeight) {
        element = ellipse(name, x, y, w, h, paint, { rotation, opacity, style: shapeStyle });
      } else {
        element = circle(name, x, y, Math.max(1, w), paint, { rotation, opacity, style: shapeStyle });
      }
      break;
    }
    case 'ellipse':
      element = ellipse(name, x, y, w, h, paint, { rotation, opacity, style: shapeStyle });
      break;
    case 'triangle':
      element = triangle(name, x, y, w, h, paint, { rotation, opacity, style: shapeStyle });
      break;
    case 'line':
      element = line(name, x, y, w, Math.max(1, h), normalizeFill(fillColor) || theme.palette.ink, {
        rotation,
        opacity,
        style: shapeStyle,
      });
      break;
    case 'polygon':
      element = polygon(name, x, y, w, h, paint, { rotation, opacity, style: shapeStyle });
      break;
    case 'diamond':
    case 'star':
    case 'arrow':
      element = rect(name, x, y, w, h, paint, {
        rotation,
        opacity,
        clipPath: CLIP_PATHS[kind],
        style: shapeStyle,
      });
      break;
    case 'rect':
    default:
      element = rect(name, x, y, w, h, paint, { rotation, opacity, style: shapeStyle });
      break;
  }

  return { element, typeLabel: TYPE_LABEL[kind] };
}
