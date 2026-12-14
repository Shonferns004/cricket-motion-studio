import type {
  AnimationTrack,
  EntityPalette,
  Graphic,
  GraphicKey,
  PaletteSwatch,
  ReconstructionGeometry,
  ReconstructionOptions,
  ReferenceAnalysis,
  ReferenceImageRecord,
  ReferenceKind,
  SceneElement,
  Theme,
  ThemeFonts,
  VisionInsight,
} from './types';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from './types';
import { buildAllGraphics, buildGraphic } from './graphics';
import { createTheme } from './themes';
import { generateGraphicMotion } from './motion';
import { beginGraphic, circle, ellipse, image, linear, path, polygon, radial, rect, rgba, solid, text, triangle } from './scene';

/* ------------------------------------------------------------------ */
/* Palette + typography helpers                                        */
/* ------------------------------------------------------------------ */

interface RGB {
  r: number;
  g: number;
  b: number;
}

export const FONT_PAIRINGS = [
  { id: 'auto', label: 'Match the reference', hint: 'Inferred from the visual language', fonts: null as ThemeFonts | null },
  { id: 'sport', label: 'Stadium condensed', hint: 'Anton · Barlow Condensed', fonts: { display: 'Anton', body: 'Barlow Condensed', numeric: 'Anton' } },
  { id: 'broadcast', label: 'Broadcast technical', hint: 'Chakra Petch · Barlow', fonts: { display: 'Chakra Petch', body: 'Barlow', numeric: 'Chakra Petch' } },
  { id: 'editorial', label: 'Editorial ceremony', hint: 'Cinzel · Barlow', fonts: { display: 'Cinzel', body: 'Barlow', numeric: 'Barlow Condensed' } },
  { id: 'geometric', label: 'Clean geometric', hint: 'Sora · Sora', fonts: { display: 'Sora', body: 'Sora', numeric: 'Sora' } },
  { id: 'arena', label: 'Arena display', hint: 'Orbitron · Sora', fonts: { display: 'Orbitron', body: 'Sora', numeric: 'Sora' } },
  { id: 'classic', label: 'Classic broadcast', hint: 'Bebas Neue · Barlow', fonts: { display: 'Bebas Neue', body: 'Barlow', numeric: 'Barlow Condensed' } },
];

export function normalizeHex(input: string | undefined, fallback = '#000000'): string {
  if (!input) return fallback;
  const value = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return `#${value
      .slice(1)
      .split('')
      .map((c) => c + c)
      .join('')}`.toLowerCase();
  }
  const rgb = value.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  return fallback;
}

function hexRgb(hex: string): RGB {
  const h = normalizeHex(hex).slice(1);
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function rgbHex({ r, g, b }: RGB): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

export function mixHex(a: string, b: string, t: number): string {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return rgbHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
}

export function luminance(hex: string): number {
  const { r, g, b } = hexRgb(hex);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function isDark(hex: string): boolean {
  return luminance(hex) < 0.36;
}

export function ensureReadablePalette(input: Partial<EntityPalette>, fallback: EntityPalette): EntityPalette {
  const palette: EntityPalette = {
    bg: normalizeHex(input.bg, fallback.bg),
    bgAlt: normalizeHex(input.bgAlt, fallback.bgAlt),
    ink: normalizeHex(input.ink, fallback.ink),
    muted: normalizeHex(input.muted, fallback.muted),
    accent: normalizeHex(input.accent, fallback.accent),
    accent2: normalizeHex(input.accent2, fallback.accent2),
    line: normalizeHex(input.line, fallback.line),
    glow: normalizeHex(input.glow, fallback.glow),
  };
  if (contrastRatio(palette.ink, palette.bg) < 4.5) {
    palette.ink = isDark(palette.bg) ? '#f7fbff' : '#11161f';
  }
  if (contrastRatio(palette.muted, palette.bg) < 3) {
    palette.muted = mixHex(palette.bg, palette.ink, isDark(palette.bg) ? 0.58 : 0.48);
  }
  palette.line = mixHex(palette.bg, palette.ink, 0.22);
  palette.glow = palette.accent;
  return palette;
}

function fontsForPairing(id: string, fallback: ThemeFonts): ThemeFonts {
  return FONT_PAIRINGS.find((pair) => pair.id === id)?.fonts ?? fallback;
}

/* ------------------------------------------------------------------ */
/* Plan defaults                                                       */
/* ------------------------------------------------------------------ */

const KINDS = new Set<string>(GRAPHIC_KEYS);

export function isGraphicKind(kind: ReferenceKind | string): kind is GraphicKey {
  return KINDS.has(kind);
}

const DEFAULT_GEOMETRY: Record<GraphicKey, ReconstructionGeometry> = {
  scoreboard: { x: 0.055, y: 0.665, w: 0.89, h: 0.24, radius: 8 },
  'compact-scoreboard': { x: 0.12, y: 0.745, w: 0.74, h: 0.16, radius: 6 },
  replay: { x: 0.07, y: 0.2, w: 0.76, h: 0.56, radius: 8 },
  'replay-in': { x: 0, y: 0, w: 1, h: 1, radius: 0 },
  'replay-overlay': { x: 0.05, y: 0.73, w: 0.82, h: 0.17, radius: 4 },
  'replay-out': { x: 0, y: 0, w: 1, h: 1, radius: 0 },
  'batting-summary': { x: 0.06, y: 0.13, w: 0.64, h: 0.7, radius: 10 },
  'bowling-summary': { x: 0.06, y: 0.13, w: 0.64, h: 0.7, radius: 10 },
  'player-intro': { x: 0.04, y: 0.09, w: 0.45, h: 0.78, radius: 8 },
  'team-intro': { x: 0.07, y: 0.12, w: 0.86, h: 0.7, radius: 10 },
  'team-compare': { x: 0.07, y: 0.14, w: 0.86, h: 0.68, radius: 8 },
  'playing-xi': { x: 0.02, y: 0.615, w: 0.96, h: 0.33, radius: 10 },
  'points-table': { x: 0.07, y: 0.1, w: 0.86, h: 0.78, radius: 8 },
  toss: { x: 0.1, y: 0.18, w: 0.8, h: 0.58, radius: 10 },
  'match-result': { x: 0.08, y: 0.2, w: 0.84, h: 0.55, radius: 10 },
  'match-info': { x: 0.08, y: 0.15, w: 0.78, h: 0.62, radius: 8 },
  'event-four': { x: 0.08, y: 0.24, w: 0.84, h: 0.5, radius: 8 },
  'event-six': { x: 0.08, y: 0.22, w: 0.84, h: 0.54, radius: 8 },
  'event-wicket': { x: 0.08, y: 0.24, w: 0.84, h: 0.5, radius: 8 },
  'event-milestone': { x: 0.08, y: 0.22, w: 0.84, h: 0.54, radius: 8 },
  'innings-break': { x: 0.08, y: 0.2, w: 0.84, h: 0.56, radius: 8 },
  'strategic-timeout': { x: 0.08, y: 0.22, w: 0.84, h: 0.52, radius: 8 },
};

export const COMPONENTS: Record<GraphicKey, string[]> = {
  scoreboard: ['Panel', 'Team section', 'Team crest', 'Team abbreviation', 'Score', 'Overs', 'Divider', 'Accent rule', 'Match status'],
  'compact-scoreboard': ['Panel', 'Team crests', 'Scores', 'Overs', 'Accent rule'],
  replay: ['Replay panel', 'Replay type', 'Play icon', 'Player name', 'Event detail', 'Progress rule', 'Team crest'],
  'replay-in': ['Coverage base', 'Teal diagonal fields', 'Silver title plate', 'Orange plate edge', 'REPLAY typography', 'Play icon', 'Kicker', 'Matchup line', 'Light sweep', 'Corner brackets'],
  'replay-overlay': ['Replay label bar', 'Teal edge', 'Play disc', 'REPLAY text', 'Slow-motion label', 'Camera chip', 'Progress rule', 'Event plate', 'Player name', 'Team crest'],
  'replay-out': ['Coverage base', 'Return fields', 'Silver plate', 'LIVE typography', 'Live dot', 'Kicker', 'Light sweep', 'Corner brackets'],
  'batting-summary': ['Summary panel', 'Batter portrait', 'Player name', 'Statistic row', 'Partnership line', 'Team accent'],
  'bowling-summary': ['Summary panel', 'Bowler portrait', 'Player name', 'Statistic row', 'Spell summary', 'Team accent'],
  'player-intro': ['Portrait stage', 'Player portrait', 'Player name', 'Jersey numeral', 'Team crest', 'Career stats'],
  'team-intro': ['Team stage', 'Team crest', 'Team name', 'Campaign line', 'Table snapshot'],
  'team-compare': ['Comparison panel', 'Two team crests', 'Team names', 'Statistic rows', 'Versus marker'],
  'playing-xi': ['Squad panel', 'Team heading', 'Player rows', 'Role labels', 'Accent rules'],
  'points-table': ['Table background', 'Table title', 'Column labels', 'Team rows', 'Points values', 'Qualification marker'],
  toss: ['Toss stage', 'Two crests', 'Toss result', 'Decision label'],
  'match-result': ['Result stage', 'Winner name', 'Result line', 'Final scores', 'Accent rule'],
  'match-info': ['Information panel', 'Venue', 'Format', 'Match date', 'Officials', 'Status'],
  'event-four': ['Event backdrop', 'FOUR type', 'Player line', 'Boundary detail', 'Accent shapes'],
  'event-six': ['Event backdrop', 'SIX type', 'Player line', 'Distance detail', 'Burst shapes'],
  'event-wicket': ['Event backdrop', 'WICKET type', 'Bowler line', 'Dismissal detail', 'Shard shapes'],
  'event-milestone': ['Event backdrop', 'Milestone type', 'Player line', 'Stat detail', 'Orbit shapes'],
  'innings-break': ['Break stage', 'Innings label', 'Score line', 'Equation', 'Team crests'],
  'strategic-timeout': ['Timeout stage', 'Team line', 'Equation', 'Status', 'Accent rule'],
};

const ANIMATION_NOTES: Record<GraphicKey, string> = {
  scoreboard: 'Accent rule wipes, team sections slide in, crests settle, scores and overs follow with a short stagger. Scoreboard holds on air.',
  'compact-scoreboard': 'Single bar lifts in, crests pop, scores count in, then holds.',
  replay: 'Replay panel enters from the left, play disc scales, title and player name reveal, progress rule sweeps; exits once.',
  'replay-in': 'Teal diagonal panels wipe in, silver plate slides across, REPLAY typography settles, orange play icon pops, a controlled light sweep crosses the plate, then the coverage clears to reveal the replay source. Full coverage holds from 0.95s to 2.45s with the cut point at 1.4s.',
  'replay-overlay': 'Transparent lower third: replay bar slides in, play disc pulses, event and player information join, camera chip and progress rule settle. Holds until the replay controller clears it.',
  'replay-out': 'Return panels enter from the right, silver LIVE plate reveals, live dot pops, then the coverage clears to the live camera. Full coverage holds from 0.30s to 1.55s with the cut point at 0.8s.',
  'batting-summary': 'Panel lifts, portrait and name reveal, statistic cells stagger; holds until cued off.',
  'bowling-summary': 'Panel lifts, portrait and bowler name reveal, spell statistics stagger; holds until cued off.',
  'player-intro': 'Portrait reveals with a scale, name and jersey number follow, career statistics stagger; exits once.',
  'team-intro': 'Crest lands, team name reveals, campaign details stagger; exits once.',
  'team-compare': 'Both team blocks enter from opposite sides, versus marker lands, statistics stagger; exits once.',
  'playing-xi': 'Squad panel enters, team columns and player rows stagger; exits once.',
  'points-table': 'Table frame enters, column rules wipe, rows stagger, qualification markers land; exits once.',
  toss: 'Crests meet, toss result and decision reveal; exits once.',
  'match-result': 'Result stage enters, winner name lands, final scores stagger; exits once.',
  'match-info': 'Information panel lifts, venue and metadata rows stagger; exits once.',
  'event-four': 'Boundary title streaks in, player information follows, exit sweeps up.',
  'event-six': 'SIX detonates from a large blurred scale, burst rays settle, player line enters, exit sweeps up.',
  'event-wicket': 'Wicket title drops hard, shards wipe, dismissal line follows, exit sweeps up.',
  'event-milestone': 'Milestone blooms from the centre, orbits settle, stat line enters, exit sweeps up.',
  'innings-break': 'Break stage cuts in, innings score and equation reveal; exits once.',
  'strategic-timeout': 'Timeout stage enters, team equation reveals; exits once.',
};

function titleFromName(name: string): string {
  const cleaned = name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Reference Theme';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 64);
}

function themeNameFromReference(name: string): string {
  const title = titleFromName(name);
  return /^reference\b/i.test(title) ? title : `Reference · ${title}`;
}

export function defaultOptionsFromAnalyses(
  references: ReferenceImageRecord[],
  analyses: ReferenceAnalysis[],
  previous?: Partial<ReconstructionOptions>,
): ReconstructionOptions {
  const primary = pickPrimaryAnalysis(analyses);
  const reference = references.find((r) => r.id === primary?.referenceId) ?? references[0];
  const palette = ensureReadablePalette(previous?.palette ?? primary?.palette ?? {}, primary?.palette ?? {
    bg: '#070b12', bgAlt: '#0e1620', ink: '#f2f6fa', muted: '#8b98a8', accent: '#22d3ee', accent2: '#ff7a1a', line: '#22303d', glow: '#22d3ee',
  });
  const geometry = primary ? geometryFromAnalysis(primary) : DEFAULT_GEOMETRY.scoreboard;
  return {
    themeName: previous?.themeName ?? primary?.plan.themeName ?? themeNameFromReference(reference?.name ?? 'Broadcast'),
    tagline: previous?.tagline ?? primary?.plan.tagline ?? 'Reconstructed from a broadcast reference.',
    canvasWidth: previous?.canvasWidth ?? 1920,
    canvasHeight: previous?.canvasHeight ?? 1080,
    fontPairing: previous?.fontPairing ?? 'auto',
    palette,
    geometry: previous?.geometry ?? geometry,
    scoreboardLayout: previous?.scoreboardLayout ?? 'auto',
    reconstructionMode: previous?.reconstructionMode ?? 'vector',
  };
}

export function pickPrimaryAnalysis(analyses: ReferenceAnalysis[]): ReferenceAnalysis | undefined {
  return (
    analyses.find((analysis) => analysis.kind === 'scoreboard') ??
    analyses.find((analysis) => isGraphicKind(analysis.kind)) ??
    analyses[0]
  );
}

export function geometryFromAnalysis(analysis: ReferenceAnalysis): ReconstructionGeometry {
  const fallback = isGraphicKind(analysis.kind) ? DEFAULT_GEOMETRY[analysis.kind] : DEFAULT_GEOMETRY.scoreboard;
  const structural = analysis.regions.filter(
    (region) =>
      region.type !== 'background' &&
      region.type !== 'text' &&
      region.w > 0.02 &&
      region.h > 0.02,
  );
  if (!structural.length) return fallback;
  // A vision provider often splits a lower-third or scoreboard into several
  // adjacent panels (team block, over tracker, batter panel, opponent cap).
  // Use the union of those structural regions so the reconstructed bar spans
  // the whole composition instead of only the widest sub-panel.
  const minX = Math.min(...structural.map((region) => region.x));
  const minY = Math.min(...structural.map((region) => region.y));
  const maxX = Math.max(...structural.map((region) => region.x + region.w));
  const maxY = Math.max(...structural.map((region) => region.y + region.h));
  return {
    x: clamp(minX, 0, 0.9),
    y: clamp(minY, 0, 0.9),
    w: clamp(maxX - minX, 0.16, 1 - clamp(minX, 0, 0.9)),
    h: clamp(maxY - minY, 0.07, 1 - clamp(minY, 0, 0.9)),
    radius: fallback.radius,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function planForAnalysis(analysis: Omit<ReferenceAnalysis, 'plan'>, reference: ReferenceImageRecord): ReferenceAnalysis {
  const kind = analysis.kind;
  const graphicKey = isGraphicKind(kind) ? kind : 'scoreboard';
  const themeName = themeNameFromReference(reference.name);
  const components = COMPONENTS[graphicKey];
  const inferred = Array.from(new Set([
    ...analysis.inferred,
    'Exact copy and team names are data-bound unless a vision provider extracted them.',
    'Decorative curves and masks are rebuilt as editable vector approximations.',
    `Unprovided graphics reuse the same palette, typography and shape language.`,
  ]));
  const plan = {
    id: `plan-${analysis.referenceId}`,
    referenceId: analysis.referenceId,
    graphicKey: kind,
    themeName,
    tagline: 'Reference-led cricket broadcast identity.',
    description: `A complete 22-graphic T20 broadcast identity reconstructed from ${reference.name}. Colour, geometry and hierarchy are inferred from the raster reference; every rebuilt layer stays editable and data-bound.`,
    canvas: { width: 1920, height: 1080 },
    palette: analysis.palette,
    fonts: analysis.fonts,
    style: analysis.style,
    regions: analysis.regions,
    components,
    animationNotes: isGraphicKind(kind) ? ANIMATION_NOTES[kind] : ANIMATION_NOTES.scoreboard,
    inferred,
    confidence: analysis.confidence,
    provider: analysis.provider,
  };
  return { ...analysis, plan };
}

export function applyVisionInsight(analysis: ReferenceAnalysis, insight: VisionInsight): ReferenceAnalysis {
  const palette = ensureReadablePalette({ ...analysis.palette, ...(insight.palette ?? {}) }, analysis.palette);
  const fonts = { ...analysis.fonts, ...(insight.fonts ?? {}) };
  const style = { ...analysis.style, ...(insight.style ?? {}) };
  const regions = insight.regions?.length ? insight.regions : analysis.regions;
  const inferred = Array.from(new Set([...analysis.inferred, ...(insight.inferred ?? []), 'Vision provider returned a structured plan; geometry remains editable.']));
  const notes = Array.from(new Set([...analysis.notes, ...(insight.notes ?? []), `Structured plan supplied by ${insight.provider}.`]));
  const next: ReferenceAnalysis = {
    ...analysis,
    palette,
    fonts,
    style,
    regions,
    components: Array.from(new Set([...analysis.components, ...(insight.components ?? [])])),
    inferred,
    notes,
    confidence: Math.max(analysis.confidence, insight.confidence ?? 0.8),
    provider: insight.provider,
    plan: {
      ...analysis.plan,
      palette,
      fonts,
      style,
      regions,
      components: Array.from(new Set([...analysis.plan.components, ...(insight.components ?? [])])),
      themeName: insight.themeName ?? analysis.plan.themeName,
      tagline: insight.tagline ?? analysis.plan.tagline,
      description: insight.description ?? analysis.plan.description,
      animationNotes: insight.animationNotes ?? analysis.plan.animationNotes,
      inferred,
      confidence: Math.max(analysis.plan.confidence, insight.confidence ?? 0.8),
      provider: insight.provider,
    },
  };
  return next;
}

/* ------------------------------------------------------------------ */
/* Theme generation                                                    */
/* ------------------------------------------------------------------ */

export function buildThemeFromAnalyses(
  references: ReferenceImageRecord[],
  analyses: ReferenceAnalysis[],
  options: ReconstructionOptions,
  author = 'You',
): Theme {
  const primary = pickPrimaryAnalysis(analyses);
  const fonts = fontsForPairing(options.fontPairing, primary?.fonts ?? { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Barlow Condensed' });
  const palette = ensureReadablePalette(options.palette, primary?.palette ?? {
    bg: '#070b12', bgAlt: '#0e1620', ink: '#f2f6fa', muted: '#8b98a8', accent: '#22d3ee', accent2: '#ff7a1a', line: '#22303d', glow: '#22d3ee',
  });
  const theme = createTheme({
    name: options.themeName || 'Reference Theme',
    archetype: inferArchetype(palette),
    palette,
    description: primary?.plan.description ?? `A complete broadcast identity reconstructed from ${references.length} reference image${references.length === 1 ? '' : 's'}.`,
    author,
  });
  theme.fonts = fonts;
  theme.tagline = options.tagline || primary?.plan.tagline || 'Reconstructed broadcast identity.';
  theme.tags = Array.from(new Set([...theme.tags.filter((tag) => tag !== 'custom'), 'reconstruction', 'reference', 'image-to-theme'])).slice(0, 8);
  theme.version = '0.1.0';
  theme.status = 'draft';
  theme.price = 0;
  theme.coverColor = palette.accent;
  theme.updatedAt = new Date().toISOString();
  theme.description = `${theme.description} Reference sources: ${references.map((reference) => reference.name).join(', ')}.`;
  const corner = primary?.style.cornerStyle ?? 'soft';
  theme.designTokens = {
    radii: {
      sharp: 2,
      soft: options.geometry.radius || 10,
      pill: 999,
    },
    spacing: [4, 8, 12, 16, 24, 32, 48, 64],
    gradients: [
      { id: 'accent-ramp', name: 'Accent ramp', paint: linear(90, [palette.accent, 0], [palette.accent2, 1]) },
      { id: 'panel-haze', name: 'Panel haze', paint: linear(118, [rgba(palette.bgAlt, 0.98), 0], [rgba(palette.bg, 0.98), 1]) },
      { id: 'signal-glow', name: 'Signal glow', paint: radial([rgba(palette.accent, 0.25), 0], [rgba(palette.accent, 0), 1]) },
    ],
    shadows: [
      { id: 'panel-lift', name: 'Panel lift', shadow: { x: 0, y: 18, blur: 52, spread: -14, color: 'rgba(0,0,0,0.42)' } },
      { id: 'type-glow', name: 'Type glow', shadow: { x: 0, y: 0, blur: 26, spread: 0, color: rgba(palette.glow, 0.22) } },
    ],
    shapes: ['rect', 'rounded-rect', 'circle', 'ellipse', 'triangle', 'polygon', 'path', 'line'],
    animation: { fps: 60, easing: 'power4.out', loop: false, hold: 0.5 },
  };
  // Keep the selected corner style visible in the token contract.
  if (corner === 'sharp') theme.designTokens.radii.soft = 4;
  if (corner === 'pill') theme.designTokens.radii.soft = 999;
  theme.graphics = buildAllGraphics(theme);

  const byKind = new Map<GraphicKey, ReferenceAnalysis>();
  analyses.forEach((analysis) => {
    if (!isGraphicKind(analysis.kind)) return;
    const current = byKind.get(analysis.kind);
    if (!current || analysis.confidence > current.confidence) byKind.set(analysis.kind, analysis);
  });

  // Every graphic is rebuilt from the same reference-led layout system. Directly
  // referenced types use their own composition; unprovided types inherit the
  // identity while using a purpose-built layout for their format.
  theme.graphics = GRAPHIC_KEYS.map((key) => {
    const source = byKind.get(key) ?? deriveAnalysis(primary, key);
    const geometry = key === primary?.kind ? options.geometry : geometryFromAnalysis(source);
    if (key === primary?.kind && options.reconstructionMode === 'exact-ticker' && options.exactImage) {
      return buildExactTickerGraphic(theme, source, options);
    }
    // Directly referenced types carry their own accents and panel tone. The
    // canvas, ink and overall hierarchy stay anchored to the primary identity.
    const graphicPalette =
      key === primary?.kind
        ? palette
        : ensureReadablePalette(
            {
              ...palette,
              bgAlt: source.palette.bgAlt,
              accent: source.palette.accent,
              accent2: source.palette.accent2,
              glow: source.palette.accent,
            },
            palette,
          );
    const graphic = buildReconstructionGraphic({ ...theme, palette: graphicPalette }, source, { ...options, geometry });
    // Directly referenced layouts keep logos and portraits blank: the studio
    // must not substitute placeholder marks for artwork that was in the source
    // image. Unreferenced graphics keep the theme's normal image bindings.
    return byKind.has(key) ? blankReferenceImages(graphic) : graphic;
  });

  theme.graphics = theme.graphics.map((graphic) => {
    if (graphic.width !== options.canvasWidth || graphic.height !== options.canvasHeight) {
      return scaleGraphic(graphic, options.canvasWidth / graphic.width, options.canvasHeight / graphic.height);
    }
    return graphic;
  });
  return repairReconstructionTheme(theme);
}

function blankReferenceImages(graphic: Graphic): Graphic {
  const removed = new Set(graphic.elements.filter((element) => element.type === 'image').map((element) => element.id));
  if (!removed.size) return graphic;
  return {
    ...graphic,
    elements: graphic.elements.filter((element) => element.type !== 'image'),
    animations: graphic.animations.filter((track) => !removed.has(track.elementId)),
  };
}

function deriveAnalysis(primary: ReferenceAnalysis | undefined, key: GraphicKey): ReferenceAnalysis {
  const base = primary ?? {
    id: 'analysis-derived',
    referenceId: 'derived',
    kind: key,
    width: 1920,
    height: 1080,
    palette: {
      bg: '#070b12', bgAlt: '#0e1620', ink: '#f2f6fa', muted: '#8b98a8', accent: '#22d3ee', accent2: '#ff7a1a', line: '#22303d', glow: '#22d3ee',
    },
    swatches: [],
    fonts: { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Barlow Condensed' },
    style: {
      background: 'dark' as const,
      cornerStyle: 'soft' as const,
      density: 'balanced' as const,
      alignment: 'center' as const,
      typography: 'condensed' as const,
      hasGradient: true,
      hasPhoto: false,
      accentBars: 1,
    },
    regions: [],
    components: COMPONENTS[key],
    inferred: [],
    confidence: 0.5,
    provider: 'heuristic' as const,
    notes: [],
    plan: {
      id: 'plan-derived',
      referenceId: 'derived',
      graphicKey: key,
      themeName: 'Reference Theme',
      tagline: 'Reconstructed broadcast identity.',
      description: 'Derived broadcast identity.',
      canvas: { width: 1920, height: 1080 },
      palette: {
        bg: '#070b12', bgAlt: '#0e1620', ink: '#f2f6fa', muted: '#8b98a8', accent: '#22d3ee', accent2: '#ff7a1a', line: '#22303d', glow: '#22d3ee',
      },
      fonts: { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Barlow Condensed' },
      style: {
        background: 'dark' as const,
        cornerStyle: 'soft' as const,
        density: 'balanced' as const,
        alignment: 'center' as const,
        typography: 'condensed' as const,
        hasGradient: true,
        hasPhoto: false,
        accentBars: 1,
      },
      regions: [],
      components: COMPONENTS[key],
      animationNotes: '',
      inferred: [],
      confidence: 0.5,
      provider: 'heuristic',
    },
  };
  return {
    ...base,
    id: `${base.id}-${key}`,
    kind: key,
    regions: [],
    components: COMPONENTS[key],
    plan: {
      ...base.plan,
      id: `${base.plan.id}-${key}`,
      graphicKey: key,
      regions: [],
      components: COMPONENTS[key],
    },
  };
}

function inferArchetype(palette: EntityPalette): Theme['archetype'] {
  const { r, g, b } = hexRgb(palette.accent);
  if (r > g * 1.45 && r > b * 1.2) return 'stadium';
  if (b > r * 1.3 && b > g * 1.05) return 'arena';
  if (r > b * 1.35 && g > b * 1.25) return 'royal';
  return 'neon';
}

export function repairReconstructionTheme(theme: Theme): Theme {
  const width = theme.graphics[0]?.width ?? 1920;
  const height = theme.graphics[0]?.height ?? 1080;
  const present = new Set(theme.graphics.map((graphic) => graphic.key));
  const graphics = [...theme.graphics];
  GRAPHIC_KEYS.forEach((key) => {
    if (present.has(key)) return;
    const graphic = buildGraphic(theme, key);
    graphics.push(width === 1920 && height === 1080 ? graphic : scaleGraphic(graphic, width / 1920, height / 1080));
  });
  theme.graphics = GRAPHIC_KEYS.map((key) => graphics.find((graphic) => graphic.key === key)).filter((graphic): graphic is Graphic => Boolean(graphic));
  theme.graphics = theme.graphics.map((graphic) => {
    const elementIds = new Set(graphic.elements.map((el) => el.id));
    const validAnimations = graphic.animations.filter((entry) => elementIds.has(entry.elementId));
    const withMotion = validAnimations.length ? { ...graphic, animations: validAnimations } : generateGraphicMotion(graphic);
    return {
      ...withMotion,
      id: withMotion.id || `graphic-${theme.id}-${withMotion.key}`,
      width,
      height,
      duration: withMotion.duration || 4,
      fps: withMotion.fps || 60,
    };
  });
  theme.updatedAt = new Date().toISOString();
  return theme;
}

function scaleGraphic(graphic: Graphic, sx: number, sy: number): Graphic {
  if (Math.abs(sx - 1) < 0.0001 && Math.abs(sy - 1) < 0.0001) return graphic;
  const scale = (value: number | undefined, factor: number) => (value == null ? value : Math.round(value * factor * 100) / 100);
  const scaleStyle = (style: SceneElement['style']): SceneElement['style'] => ({
    ...style,
    fontSize: scale(style.fontSize, sy),
    letterSpacing: scale(style.letterSpacing, sx),
    padding: style.padding ? (style.padding.map((n) => Math.round(n * sx)) as [number, number, number, number]) : style.padding,
    radii: style.radii ? (style.radii.map((n) => Math.round(n * Math.min(sx, sy))) as [number, number, number, number]) : style.radii,
    strokes: style.strokes?.map((stroke) => ({ ...stroke, width: Math.max(0.5, Math.round(stroke.width * Math.min(sx, sy) * 100) / 100) })),
    shadow: style.shadow ? { ...style.shadow, x: Math.round(style.shadow.x * sx), y: Math.round(style.shadow.y * sy), blur: Math.round(style.shadow.blur * Math.min(sx, sy)), spread: Math.round(style.shadow.spread * Math.min(sx, sy)) } : style.shadow,
  });
  const scaleElement = (el: SceneElement): SceneElement => ({
    ...el,
    x: Math.round(el.x * sx * 100) / 100,
    y: Math.round(el.y * sy * 100) / 100,
    w: Math.round(el.w * sx * 100) / 100,
    h: Math.round(el.h * sy * 100) / 100,
    style: scaleStyle(el.style),
    children: el.children?.map(scaleElement),
  });
  const animations: AnimationTrack[] = graphic.animations.map((entry) => ({
    ...entry,
    keyframes: entry.keyframes.map((frame) => ({
      ...frame,
      props: {
        ...frame.props,
        x: frame.props.x != null ? Math.round(frame.props.x * sx * 100) / 100 : undefined,
        y: frame.props.y != null ? Math.round(frame.props.y * sy * 100) / 100 : undefined,
        w: frame.props.w != null ? Math.round(frame.props.w * sx * 100) / 100 : undefined,
        h: frame.props.h != null ? Math.round(frame.props.h * sy * 100) / 100 : undefined,
      },
    })),
  }));
  return {
    ...graphic,
    width: Math.round(graphic.width * sx),
    height: Math.round(graphic.height * sy),
    elements: graphic.elements.map(scaleElement),
    animations,
  };
}

/* ------------------------------------------------------------------ */
/* Strategy builders                                                   */
/* ------------------------------------------------------------------ */

interface BuildCtx {
  theme: Theme;
  analysis: ReferenceAnalysis;
  options: ReconstructionOptions;
  W: number;
  H: number;
  p: EntityPalette;
  display: string;
  body: string;
  numeric: string;
  geo: { x: number; y: number; w: number; h: number };
  radius: number;
}

function ctxFor(theme: Theme, analysis: ReferenceAnalysis, options: ReconstructionOptions): BuildCtx {
  // Reconstruction is authored on the native broadcast canvas; the finished
  // theme is scaled uniformly if the operator picked HD or 4K output.
  const W = 1920;
  const H = 1080;
  const geo = {
    x: clamp(options.geometry.x, 0, 0.92) * W,
    y: clamp(options.geometry.y, 0, 0.92) * H,
    w: clamp(options.geometry.w, 0.12, 1) * W,
    h: clamp(options.geometry.h, 0.06, 0.92) * H,
  };
  return {
    theme,
    analysis,
    options,
    W,
    H,
    p: theme.palette,
    display: theme.fonts.display,
    body: theme.fonts.body,
    numeric: theme.fonts.numeric,
    geo,
    radius: options.geometry.radius,
  };
}

function radii(ctx: BuildCtx, radius = ctx.radius): [number, number, number, number] {
  if (ctx.analysis.style.cornerStyle === 'sharp') return [2, 2, 2, 2];
  if (ctx.analysis.style.cornerStyle === 'pill') return [999, 999, 999, 999];
  return [radius, radius, radius, radius];
}

function panel(ctx: BuildCtx, name = 'Reference panel', opacity = 0.97) {
  return rect(name, ctx.geo.x, ctx.geo.y, ctx.geo.w, ctx.geo.h, linear(118, [rgba(ctx.p.bgAlt, opacity), 0], [rgba(ctx.p.bg, opacity), 1]), {
    role: 'panel',
    style: {
      radii: radii(ctx),
      strokes: [{ id: `${name}-stroke`, color: rgba(ctx.p.line, 0.95), width: 1 }],
      shadow: { x: 0, y: 18, blur: 52, spread: -14, color: 'rgba(0,0,0,0.42)' },
    },
  });
}

function accentBar(ctx: BuildCtx, name = 'Reference accent rule', height = 6) {
  return rect(name, ctx.geo.x, ctx.geo.y, ctx.geo.w, Math.max(3, Math.round(ctx.geo.h * 0.035)), linear(90, [ctx.p.accent, 0], [ctx.p.accent2, 1]), {
    role: 'accent',
  });
}

function shard(ctx: BuildCtx, name: string, x: number, y: number, w: number, h: number, side: 'left' | 'right') {
  return rect(name, x, y, w, h, linear(side === 'left' ? 90 : 270, [rgba(ctx.p.accent, 0.26), 0], [rgba(ctx.p.accent, 0.02), 1]), {
    role: 'accent',
    style: { clipPath: side === 'left' ? 'polygon(0 0, 100% 0, 64% 100%, 0 100%)' : 'polygon(36% 0, 100% 0, 100% 100%, 0 100%)' },
  });
}

function smallLabel(ctx: BuildCtx, name: string, x: number, y: number, w: number, content: string, color = ctx.p.accent, size = 12, align: 'left' | 'center' | 'right' = 'left') {
  return text(name, x, y, w, size + 10, content, {
    family: ctx.body,
    size,
    weight: 700,
    color,
    letterSpacing: 2.1,
    align,
  });
}

function statBlock(ctx: BuildCtx, name: string, x: number, y: number, w: number, label: string, value: string, accent = false) {
  return [
    text(`${name} label`, x, y, w, 16, label, { family: ctx.body, size: 10, weight: 600, color: ctx.p.muted, letterSpacing: 1.4 }),
    text(`${name} value`, x, y + 18, w, 48, value, {
      family: ctx.numeric,
      size: 34,
      weight: 700,
      color: accent ? ctx.p.accent : ctx.p.ink,
      letterSpacing: 0.2,
    }),
  ];
}

function regionPx(region: { x: number; y: number; w: number; h: number }, W: number, H: number) {
  return {
    x: clamp(region.x, 0, 1) * W,
    y: clamp(region.y, 0, 1) * H,
    w: clamp(region.w, 0.01, 1) * W,
    h: clamp(region.h, 0.01, 1) * H,
  };
}

function detectSplitScoreboard(analysis: ReferenceAnalysis, requireVs = true) {
  const hasVs = analysis.regions.some((region) => /vs|versus|center|centre/i.test(region.name)) || analysis.components.some((component) => /vs|versus/i.test(component));
  if (requireVs && !hasVs) return null;
  const panels = analysis.regions
    .filter((region) => (region.type === 'panel' || region.type === 'section') && region.w >= 0.18 && region.w <= 0.56 && region.h >= 0.12)
    .sort((a, b) => a.x - b.x);
  let left: (typeof panels)[number] | undefined;
  let right: (typeof panels)[number] | undefined;
  for (let i = 0; i < panels.length; i += 1) {
    for (let j = i + 1; j < panels.length; j += 1) {
      const a = panels[i];
      const b = panels[j];
      if (b.x < a.x + a.w * 0.65) continue;
      const overlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlap < Math.min(a.h, b.h) * 0.55) continue;
      left = a;
      right = b;
      break;
    }
    if (left && right) break;
  }
  if (!left || !right) return null;
  const vs = analysis.regions.find((region) => /vs|versus|center|centre/i.test(region.name) || (region.type === 'accent' && region.x > left.x + left.w && region.x < right.x));
  const stats = analysis.regions.find((region) => region.type === 'section' && region.y >= Math.min(left.y + left.h, right.y + right.h) - 0.03 && region.w > 0.3);
  return { left, right, vs, stats };
}

function buildSplitScoreboard(ctx: BuildCtx, split: NonNullable<ReturnType<typeof detectSplitScoreboard>>): SceneElement[] {
  const { W, H, p } = ctx;
  const left = regionPx(split.left, W, H);
  const right = regionPx(split.right, W, H);
  const vs = split.vs ? regionPx(split.vs, W, H) : { x: (left.x + left.w + right.x) / 2 - 54, y: Math.min(left.y, right.y) + Math.min(left.h, right.h) * 0.38, w: 108, h: 86 };
  const stats = split.stats
    ? regionPx(split.stats, W, H)
    : { x: left.x, y: Math.max(left.y + left.h, right.y + right.h) + 10, w: right.x + right.w - left.x, h: 42 };
  const leftClip = 'polygon(0 12%, 100% 0, 90% 100%, 0 100%)';
  const rightClip = 'polygon(10% 0, 100% 8%, 100% 100%, 0 100%)';
  const scoreSize = Math.max(42, Math.min(88, left.h * 0.31));
  const nameSize = Math.max(18, Math.min(30, left.h * 0.1));
  const crestSize = Math.max(46, Math.min(82, left.h * 0.32));
  const statsH = Math.max(34, Math.min(54, stats.h));
  const statY = Math.min(H - statsH - 8, stats.y);
  const tabY = Math.min(H - 30, statY + statsH + 6);
  const statW = stats.w / 4;
  const statItems = [
    ['PARTNERSHIP', '{partnership.runs}'],
    ['TARGET', '{match.target}'],
    ['CRR', '{match.rr}'],
    ['RRR', '{match.rrr}'],
  ];
  const elements: SceneElement[] = [
    rect('Left panel border', left.x, left.y, left.w, left.h, linear(90, [p.accent, 0], [p.accent2, 1]), {
      style: { clipPath: leftClip, opacity: 0.92 },
    }),
    rect('Left panel', left.x + 3, left.y + 3, left.w - 6, left.h - 6, linear(112, [rgba(p.bgAlt, 0.98), 0], [rgba(p.bg, 0.99), 1]), {
      role: 'panel',
      style: { clipPath: leftClip },
    }),
    image('Home crest', left.x + left.w * 0.06, left.y + left.h * 0.2, crestSize, crestSize, '{home.logo}'),
    smallLabel(ctx, 'Home team kicker', left.x + left.w * 0.06 + crestSize + 18, left.y + left.h * 0.16, left.w * 0.56, 'TEAM', p.accent, 11),
    text('Home team name', left.x + left.w * 0.06 + crestSize + 16, left.y + left.h * 0.24, left.w * 0.58, nameSize * 1.4, '{home.short}', {
      family: ctx.display,
      size: nameSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 2,
    }),
    text('Home score', left.x + left.w * 0.06 + crestSize + 16, left.y + left.h * 0.4, left.w * 0.58, scoreSize * 1.05, '{home.score}', {
      family: ctx.numeric,
      size: scoreSize,
      weight: 700,
      color: p.accent,
      letterSpacing: 0,
    }),
    text('Home overs', left.x + left.w * 0.06 + crestSize + 18, left.y + left.h * 0.73, left.w * 0.5, 24, 'OVERS {home.overs}', {
      family: ctx.body,
      size: 13,
      weight: 600,
      color: p.muted,
      letterSpacing: 1.3,
    }),
    rect('Home live dot', left.x + left.w * 0.06, left.y + left.h * 0.88, 7, 7, solid('#ff3b46'), { style: { radii: [4, 4, 4, 4] } }),
    text('Home live label', left.x + left.w * 0.06 + 12, left.y + left.h * 0.855, 46, 18, 'LIVE', {
      family: ctx.body,
      size: 10,
      weight: 700,
      color: '#ff6b73',
      letterSpacing: 1,
    }),
    text('Home run rate', left.x + left.w * 0.06 + 70, left.y + left.h * 0.855, 140, 18, 'RR {home.rr}', {
      family: ctx.body,
      size: 10,
      weight: 600,
      color: rgba(p.ink, 0.72),
      letterSpacing: 0.8,
    }),
    rect('Right panel border', right.x, right.y, right.w, right.h, linear(90, [p.accent2, 0], [p.accent, 1]), {
      style: { clipPath: rightClip, opacity: 0.9 },
    }),
    rect('Right panel', right.x + 3, right.y + 3, right.w - 6, right.h - 6, linear(112, [rgba(p.bgAlt, 0.98), 0], [rgba(p.bg, 0.99), 1]), {
      role: 'panel',
      style: { clipPath: rightClip },
    }),
    image('Away crest', right.x + right.w - right.w * 0.06 - crestSize, right.y + right.h * 0.2, crestSize, crestSize, '{away.logo}'),
    text('Away team kicker', right.x + right.w * 0.12, right.y + right.h * 0.16, right.w * 0.55, 20, 'TEAM', {
      family: ctx.body,
      size: 11,
      weight: 700,
      color: p.accent2,
      letterSpacing: 2.2,
      align: 'right',
    }),
    text('Away team name', right.x + right.w * 0.12, right.y + right.h * 0.24, right.w * 0.56, nameSize * 1.4, '{away.short}', {
      family: ctx.display,
      size: nameSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 2,
      align: 'right',
    }),
    text('Away score', right.x + right.w * 0.12, right.y + right.h * 0.4, right.w * 0.56, scoreSize * 1.05, '{away.score}', {
      family: ctx.numeric,
      size: scoreSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 0,
      align: 'right',
    }),
    text('Away equation', right.x + right.w * 0.16, right.y + right.h * 0.72, right.w * 0.7, 52, '{match.equation}', {
      family: ctx.body,
      size: 14,
      weight: 700,
      color: p.ink,
      letterSpacing: 0.7,
      lineHeight: 1.2,
      align: 'right',
    }),
    rect('VS badge', vs.x, vs.y, vs.w, vs.h, linear(135, [p.accent, 0], [rgba(p.bgAlt, 0.98), 1]), {
      style: {
        clipPath: 'polygon(18% 0, 100% 16%, 82% 100%, 0 84%)',
        strokes: [{ id: 'vs-stroke', color: rgba(p.ink, 0.5), width: 1 }],
      },
    }),
    text('VS label', vs.x + 4, vs.y + vs.h * 0.18, vs.w - 8, vs.h * 0.55, 'VS', {
      family: ctx.display,
      size: Math.max(22, Math.min(48, vs.h * 0.46)),
      weight: 700,
      color: p.ink,
      align: 'center',
    }),
    rect('Stats strip', stats.x, statY, stats.w, statsH, solid(rgba(p.bgAlt, 0.86)), {
      role: 'row',
      style: { strokes: [{ id: 'stats-stroke', color: rgba(p.accent, 0.45), width: 1 }] },
    }),
    ...statItems.flatMap(([label, value], index) => [
      text(`Stat label ${label}`, stats.x + index * statW + 14, statY + 8, statW - 28, 14, label, {
        family: ctx.body,
        size: 9,
        weight: 700,
        color: p.muted,
        letterSpacing: 1.5,
      }),
      text(`Stat value ${label}`, stats.x + index * statW + 14, statY + 20, statW - 28, 24, value, {
        family: ctx.numeric,
        size: 17,
        weight: 700,
        color: index === 1 ? p.accent2 : index === 3 ? p.accent : p.ink,
        align: 'right',
      }),
      ...(index > 0 ? [rect(`Stat divider ${index}`, stats.x + index * statW, statY + 5, 1, statsH - 10, solid(rgba(p.ink, 0.13)))] : []),
    ]),
    rect('Scoreboard tab', left.x + 4, tabY, 132, 24, solid(rgba(p.bg, 0.94)), {
      style: { radii: [0, 0, 3, 3], strokes: [{ id: 'tab-stroke', color: rgba(p.accent, 0.55), width: 1 }] },
    }),
    text('Scoreboard tab label', left.x + 16, tabY + 4, 112, 16, 'SCOREBOARD', {
      family: ctx.body,
      size: 9,
      weight: 700,
      color: rgba(p.ink, 0.78),
      letterSpacing: 2,
    }),
  ];
  return elements;
}

function wantsSegmentedScoreboard(analysis: ReferenceAnalysis) {
  const text = [...analysis.components, ...analysis.regions.map((region) => region.name)].join(' ').toLowerCase();
  return /this over|over\b|batter|bowler|partnership|run rate|strike rate|stats?/.test(text) && !/vs|versus/.test(text);
}

function forcedSplit(ctx: BuildCtx) {
  const { geo, W, H } = ctx;
  const region = (id: string, name: string, x: number, y: number, w: number, h: number) => ({
    id,
    name,
    type: 'panel' as const,
    x: clamp(x, 0, 1),
    y: clamp(y, 0, 1),
    w: clamp(w, 0.05, 1),
    h: clamp(h, 0.05, 1),
    confidence: 0.5,
    inferred: true,
  });
  return {
    left: region('forced-left', 'Left team panel', geo.x / W, geo.y / H, (geo.w * 0.44) / W, geo.h / H),
    right: region('forced-right', 'Right team panel', (geo.x + geo.w * 0.56) / W, geo.y / H, (geo.w * 0.44) / W, geo.h / H),
    vs: region('forced-vs', 'VS badge', (geo.x + geo.w * 0.46) / W, (geo.y + geo.h * 0.35) / H, (geo.w * 0.08) / W, (geo.h * 0.3) / H),
    stats: undefined,
  };
}

function buildSegmentedScoreboard(ctx: BuildCtx): SceneElement[] {
  const { W, H, p } = ctx;
  const structural = ctx.analysis.regions.filter((region) => region.type !== 'background' && region.type !== 'text');
  const teamRegion = structural.find((region) => /team|score|lime/i.test(region.name) && region.w < 0.4);
  const overRegion = structural.find((region) => /over|tracker/i.test(region.name) && region.w < 0.4);
  const batterRegion = structural.find((region) => /batter|cream|stat/i.test(region.name) && region.w > 0.2);
  const opponentRegion = structural.find((region) => /opponent|end.cap|navy/i.test(region.name) && region.w < 0.3);
  const teamColor = teamRegion?.color ?? p.accent;
  const overColor = overRegion?.color ?? p.bgAlt;
  const batterColor = batterRegion?.color ?? p.bg;
  const opponentColor = opponentRegion?.color ?? p.bgAlt;
  const textOn = (background: string) => (isDark(background) ? '#ffffff' : '#10151b');
  const teamText = textOn(teamColor);
  const overText = textOn(overColor);
  const batterText = textOn(batterColor);
  const opponentText = textOn(opponentColor);

  const expand = ctx.geo.w < W * 0.7;
  const w = expand ? W : ctx.geo.w;
  const h = Math.max(112, Math.min(ctx.geo.h, H * 0.24));
  const x = expand ? 0 : ctx.geo.x;
  const y = Math.min(ctx.geo.y, H - h - 36);
  // Lay the detected segments out contiguously. Vision models sometimes return
  // slightly gapped or overlapping x coordinates even though the ticker has no
  // gaps; widths are reliable, absolute x is not.
  let leftW = Math.max(w * 0.08, (teamRegion?.w ?? 0.18) * w);
  let overW = Math.max(w * 0.08, (overRegion?.w ?? 0.18) * w);
  let rightW = Math.max(w * 0.06, (opponentRegion?.w ?? 0.12) * w);
  let middleW = w - leftW - overW - rightW;
  const minMiddle = w * 0.28;
  if (middleW < minMiddle) {
    const scale = (w - minMiddle) / Math.max(1, leftW + overW + rightW);
    leftW *= scale;
    overW *= scale;
    rightW *= scale;
    middleW = w - leftW - overW - rightW;
  }
  const divider = structural.find((region) => region.type === 'line' && /bowl|divider|column/i.test(region.name));
  const dividerRatio = divider && batterRegion && batterRegion.w > 0.05
    ? Math.min(0.86, Math.max(0.48, (divider.x - batterRegion.x) / batterRegion.w))
    : 0.7;
  const overX = x + leftW;
  const batX = overX + overW;
  const middleEnd = batX + middleW;
  const bowlX = batX + middleW * dividerRatio;
  const batW = Math.max(w * 0.12, bowlX - batX);
  const bowlW = Math.max(w * 0.08, middleEnd - bowlX);
  const rightX = middleEnd;
  const pad = Math.max(10, Math.round(h * 0.09));
  const scoreSize = Math.round(Math.max(30, Math.min(58, h * 0.3)));
  const teamSize = Math.round(Math.max(12, Math.min(22, h * 0.105)));
  const ballGap = 3;
  const ballW = (overW - pad * 2 - ballGap * 5) / 6;
  const ballH = Math.min(26, h * 0.17);
  const batterRowH = (h - pad * 2) / 2;
  const elements: SceneElement[] = [
    rect('Segmented scoreboard panel', x, y, w, h, linear(120, [rgba(p.bgAlt, 0.99), 0], [rgba(p.bg, 0.995), 1]), {
      role: 'panel',
      style: {
        radii: radii(ctx, 4),
        strokes: [{ id: 'segmented-edge', color: rgba(p.ink, 0.13), width: 1 }],
        shadow: { x: 0, y: 16, blur: 44, spread: -12, color: 'rgba(0,0,0,0.4)' },
      },
    }),
    rect('Segmented top accent', x, y, w, 4, linear(90, [p.accent, 0], [p.accent2, 1]), { role: 'accent' }),
    rect('Segmented left field', x, y, leftW, h, solid(teamColor), { style: { radii: [4, 0, 0, 4] } }),
    rect('Segmented over field', overX, y, overW, h, solid(overColor)),
    rect('Segmented batting field', batX, y, batW, h, solid(batterColor)),
    rect('Segmented bowling field', bowlX, y, bowlW, h, solid(batterColor)),
    rect('Segmented opponent field', rightX, y, rightW, h, solid(opponentColor), { style: { radii: [0, 4, 4, 0] } }),
    rect('Segmented divider left', overX, y, 1, h, solid(rgba(p.bg, 0.42))),
    rect('Segmented divider batter', batX, y, 1, h, solid(rgba(p.bg, 0.3))),
    rect('Segmented divider bowler', bowlX, y, 1, h, solid(rgba(p.bg, 0.3))),
    rect('Segmented divider right', rightX, y, 1, h, solid(rgba(p.bg, 0.42))),
    image('Segmented team crest', x + pad, y + h * 0.16, Math.min(54, h * 0.36), Math.min(54, h * 0.36), '{batting.logo}'),
    text('Segmented team name', x + pad + Math.min(58, h * 0.38) + 8, y + h * 0.15, leftW - pad * 2 - Math.min(58, h * 0.38), teamSize, '{batting.short}', {
      family: ctx.display, size: teamSize, weight: 700, color: teamText, letterSpacing: 1.4,
    }),
    text('Segmented score', x + pad, y + h * 0.4, leftW - pad * 2, scoreSize * 1.1, '{batting.score}', {
      family: ctx.numeric, size: scoreSize, weight: 700, color: teamText, letterSpacing: 0,
    }),
    text('Segmented overs', x + pad, y + h * 0.82, leftW - pad * 2, 18, 'OVERS {batting.overs}', {
      family: ctx.body, size: Math.max(9, h * 0.05), weight: 600, color: rgba(teamText, 0.82), letterSpacing: 0.8,
    }),
    smallLabel(ctx, 'Segmented over label', overX + pad, y + pad, overW - pad * 2, 'THIS OVER', p.accent, Math.max(8, h * 0.055)),
    ...[0, 1, 2, 3, 4, 5].flatMap((index) => {
      const bx = overX + pad + index * (ballW + ballGap);
      return [
        rect(`Over ball ${index + 1} background`, bx, y + h - pad - ballH, ballW, ballH, solid(index % 2 ? p.accent2 : p.accent), {
          style: { radii: [2, 2, 2, 2] },
        }),
        text(`Over ball ${index + 1}`, bx, y + h - pad - ballH + 2, ballW, ballH - 4, `{recentBalls.${index}}`, {
          family: ctx.numeric, size: Math.max(11, ballH * 0.62), weight: 700, color: isDark(index % 2 ? p.accent2 : p.accent) ? '#ffffff' : '#10151b', align: 'center',
        }),
      ];
    }),
    smallLabel(ctx, 'Segmented batter label', batX + pad, y + pad, batW - pad * 2, 'BATTERS', rgba(batterText, 0.62), Math.max(8, h * 0.055)),
    text('Segmented striker name', batX + pad, y + pad + 12, batW - pad * 2, batterRowH * 0.48, '{batter.name}', {
      family: ctx.body, size: Math.max(10, h * 0.078), weight: 700, color: batterText, letterSpacing: 0.5,
    }),
    text('Segmented striker stats', batX + pad, y + pad + 12 + batterRowH * 0.42, batW - pad * 2, batterRowH * 0.4, '{batter.runs} ({batter.balls})', {
      family: ctx.numeric, size: Math.max(12, h * 0.1), weight: 700, color: batterText,
    }),
    text('Segmented non striker name', batX + pad, y + h / 2 + 4, batW * 0.52, batterRowH * 0.45, '{nonStriker.name}', {
      family: ctx.body, size: Math.max(9, h * 0.064), weight: 600, color: rgba(batterText, 0.86),
    }),
    text('Segmented non striker stats', batX + pad + batW * 0.52, y + h / 2 + 4, batW * 0.4, batterRowH * 0.45, '{nonStriker.runs} ({nonStriker.balls})', {
      family: ctx.numeric, size: Math.max(10, h * 0.072), weight: 600, color: rgba(batterText, 0.75), align: 'right',
    }),
    smallLabel(ctx, 'Segmented bowler label', bowlX + pad, y + pad, bowlW - pad * 2, 'BOWLING', rgba(batterText, 0.62), Math.max(8, h * 0.055)),
    text('Segmented bowler name', bowlX + pad, y + pad + 14, bowlW - pad * 2, h * 0.2, '{bowler.name}', {
      family: ctx.body, size: Math.max(10, h * 0.075), weight: 700, color: batterText, letterSpacing: 0.4,
    }),
    text('Segmented bowler figures', bowlX + pad, y + h * 0.54, bowlW - pad * 2, h * 0.24, '{bowler.wickets}-{bowler.runs}', {
      family: ctx.numeric, size: Math.max(15, h * 0.14), weight: 700, color: batterText,
    }),
    text('Segmented bowler overs', bowlX + pad, y + h * 0.78, bowlW - pad * 2, 18, '({bowler.overs})', {
      family: ctx.body, size: Math.max(9, h * 0.05), weight: 600, color: rgba(batterText, 0.6),
    }),
    image('Segmented opponent crest', rightX + rightW / 2 - Math.min(38, rightW * 0.32), y + h * 0.23, Math.min(76, rightW * 0.64), Math.min(76, rightW * 0.64), '{bowling.logo}'),
    text('Segmented opponent name', rightX + 4, y + h * 0.75, rightW - 8, 18, '{bowling.short}', {
      family: ctx.body, size: Math.max(8, h * 0.052), weight: 700, color: opponentText, align: 'center', letterSpacing: 1,
    }),
    rect('Segmented scoreboard tab', x + 4, y + h + 4, 106, 21, solid(rgba(p.bg, 0.95)), {
      style: { radii: [0, 0, 3, 3], strokes: [{ id: 'segmented-tab-edge', color: rgba(p.accent, 0.5), width: 1 }] },
    }),
    text('Segmented scoreboard tab label', x + 14, y + h + 7, 88, 14, 'SCOREBOARD', {
      family: ctx.body, size: 8, weight: 700, color: rgba(p.ink, 0.8), letterSpacing: 1.8,
    }),
  ];
  return elements;
}

function buildBar(ctx: BuildCtx, compact: boolean): SceneElement[] {
  const layout = ctx.options.scoreboardLayout ?? 'auto';
  if (!compact) {
    if (layout === 'split') return buildSplitScoreboard(ctx, detectSplitScoreboard(ctx.analysis, false) ?? forcedSplit(ctx));
    if (layout === 'segmented') return buildSegmentedScoreboard(ctx);
    if (layout === 'auto') {
      const split = detectSplitScoreboard(ctx.analysis, true);
      if (split) return buildSplitScoreboard(ctx, split);
      if (wantsSegmentedScoreboard(ctx.analysis)) return buildSegmentedScoreboard(ctx);
    }
  }
  const { geo, p } = ctx;
  const h = Math.min(geo.h, compact ? ctx.H * 0.18 : ctx.H * 0.3);
  const x = geo.x;
  const y = Math.min(geo.y, ctx.H - h - 12);
  const w = geo.w;
  const pad = Math.max(14, h * 0.12);
  const crest = Math.min(h * 0.46, compact ? 54 : 88);
  const scoreSize = Math.max(28, Math.min(compact ? 48 : 70, h * 0.31));
  const teamSize = Math.max(16, Math.min(compact ? 24 : 34, h * 0.18));
  const dividerX = x + w * 0.36;
  const dividerX2 = x + w * 0.64;
  const elements: SceneElement[] = [
    rect('Reference panel', x, y, w, h, linear(118, [rgba(p.bgAlt, 0.97), 0], [rgba(p.bg, 0.98), 1]), {
      role: 'panel',
      style: {
        radii: radii(ctx, compact ? 4 : 8),
        strokes: [{ id: 'bar-stroke', color: rgba(p.line, 0.95), width: 1 }],
        shadow: { x: 0, y: 16, blur: 50, spread: -14, color: 'rgba(0,0,0,0.46)' },
      },
    }),
    accentBar(ctx, 'Top accent rule', compact ? 4 : 6),
    shard(ctx, 'Panel left cut', x, y, Math.min(w * 0.18, 210), h, 'left'),
    shard(ctx, 'Panel right cut', x + w - Math.min(w * 0.2, 240), y, Math.min(w * 0.2, 240), h, 'right'),
    rect('Team divider left', dividerX, y + pad, 1, h - pad * 2, solid(rgba(p.ink, 0.16))),
    rect('Team divider right', dividerX2, y + pad, 1, h - pad * 2, solid(rgba(p.ink, 0.16))),
    image('Home crest', x + pad, y + (h - crest) / 2, crest, crest, '{home.logo}'),
    image('Away crest', x + w - pad - crest, y + (h - crest) / 2, crest, crest, '{away.logo}'),
    text('Home short name', x + pad + crest + 14, y + h * 0.23, dividerX - (x + pad + crest + 24), teamSize, '{home.short}', {
      family: ctx.display,
      size: teamSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 1.2,
    }),
    text('Home score', x + pad + crest + 14, y + h * 0.43, dividerX - (x + pad + crest + 24), scoreSize * 1.1, '{home.score}', {
      family: ctx.numeric,
      size: scoreSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 0.2,
    }),
    text('Home overs', x + pad + crest + 14, y + h * 0.79, dividerX - (x + pad + crest + 24), 22, 'OVERS {home.overs}', {
      family: ctx.body,
      size: compact ? 10 : 12,
      weight: 600,
      color: p.muted,
      letterSpacing: 1.7,
    }),
    text('Away short name', dividerX2 + pad + crest + 14, y + h * 0.23, x + w - pad - (dividerX2 + pad + crest + 24), teamSize, '{away.short}', {
      family: ctx.display,
      size: teamSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 1.2,
    }),
    text('Away score', dividerX2 + pad + crest + 14, y + h * 0.43, x + w - pad - (dividerX2 + pad + crest + 24), scoreSize * 1.1, '{away.score}', {
      family: ctx.numeric,
      size: scoreSize,
      weight: 700,
      color: p.ink,
      letterSpacing: 0.2,
    }),
    text('Away overs', dividerX2 + pad + crest + 14, y + h * 0.79, x + w - pad - (dividerX2 + pad + crest + 24), 22, 'OVERS {away.overs}', {
      family: ctx.body,
      size: compact ? 10 : 12,
      weight: 600,
      color: p.muted,
      letterSpacing: 1.7,
    }),
    rect('Status chip', dividerX + (dividerX2 - dividerX) / 2 - 58, y + h * 0.2, 116, 24, solid(rgba(p.accent, 0.16)), {
      style: { radii: [12, 12, 12, 12], strokes: [{ id: 'status-stroke', color: rgba(p.accent, 0.5), width: 1 }] },
    }),
    text('Match status', dividerX + (dividerX2 - dividerX) / 2 - 50, y + h * 0.2 + 4, 100, 16, '{match.status}', {
      family: ctx.body,
      size: 9,
      weight: 700,
      color: p.accent,
      letterSpacing: 1.3,
      align: 'center',
    }),
    text('Match equation', dividerX + 8, y + h * 0.44, dividerX2 - dividerX - 16, h * 0.34, '{match.equation}', {
      family: ctx.body,
      size: compact ? 10 : 13,
      weight: 600,
      color: p.ink,
      letterSpacing: 1.1,
      align: 'center',
      lineHeight: 1.24,
    }),
    text('Venue line', dividerX + 8, y + h * 0.75, dividerX2 - dividerX - 16, 18, '{match.venue} · {match.format}', {
      family: ctx.body,
      size: 9,
      weight: 500,
      color: p.muted,
      letterSpacing: 1.1,
      align: 'center',
    }),
    rect('Home team colour', x + pad, y + h - 8, Math.max(20, w * 0.22), 4, solid('{home.color}'), { role: 'line' }),
    rect('Away team colour', x + w - pad - Math.max(20, w * 0.22), y + h - 8, Math.max(20, w * 0.22), 4, solid('{away.color}'), { role: 'line' }),
  ];
  if (!compact) {
    elements.push(
      smallLabel(ctx, 'Tournament kicker', x + pad, y + 8, w * 0.5, '{match.tournament} · {match.inningsLabel}', p.accent, 9),
    );
  }
  return elements;
}

function buildSummary(ctx: BuildCtx, bowling: boolean): SceneElement[] {
  const x = ctx.geo.x;
  const y = ctx.geo.y;
  const w = ctx.geo.w;
  const h = ctx.geo.h;
  const pad = Math.round(h * 0.055);
  const side = Math.round(w * 0.28);
  const leftColor = bowling ? ctx.p.accent2 : ctx.p.accent;
  const name = bowling ? '{bowler.name}' : '{batter.name}';
  const role = bowling ? '{bowler.role} · {bowling.name}' : '{batter.role} · {batting.name}';
  const stats = bowling
    ? [
        ['OVERS', '{bowler.overs}', false],
        ['MAIDENS', '{bowler.maidens}', false],
        ['RUNS', '{bowler.runs}', false],
        ['WICKETS', '{bowler.wickets}', true],
        ['ECONOMY', '{bowler.economy}', false],
      ]
    : [
        ['RUNS', '{batter.runs}', true],
        ['BALLS', '{batter.balls}', false],
        ['FOURS', '{batter.fours}', false],
        ['SIXES', '{batter.sixes}', false],
        ['STRIKE RATE', '{batter.sr}', false],
      ];
  const statW = (w - side - pad * 3) / stats.length;
  return [
    panel(ctx, 'Summary panel'),
    rect('Player field', x + pad, y + pad, side, h - pad * 2, linear(130, [rgba(leftColor, 0.34), 0], [rgba(ctx.p.bg, 0.78), 1]), {
      style: { radii: radii(ctx, Math.max(2, ctx.radius - 2)), strokes: [{ id: 'player-field', color: rgba(leftColor, 0.38), width: 1 }] },
    }),
    image(bowling ? 'Bowler portrait' : 'Batter portrait', x + pad + 8, y + pad + 8, side - 16, h - pad * 2 - 16, bowling ? '{bowler.portrait}' : '{batter.portrait}', {
      role: 'portrait',
    }),
    rect('Team colour bar', x + pad, y + pad, 5, h - pad * 2, solid(bowling ? '{bowling.color}' : '{batting.color}')),
    smallLabel(ctx, bowling ? 'Bowling kicker' : 'Batting kicker', x + side + pad * 2, y + pad, w - side - pad * 3, bowling ? 'BOWLING · {match.inningsLabel}' : 'BATTING · {match.inningsLabel}', leftColor, 12),
    text('Player display name', x + side + pad * 2, y + pad + 26, w - side - pad * 3, Math.min(h * 0.24, 70), name, {
      family: ctx.display,
      size: Math.round(Math.min(58, h * 0.12)),
      weight: 700,
      color: ctx.p.ink,
      letterSpacing: 0.8,
    }),
    text('Player meta line', x + side + pad * 2, y + pad + 26 + Math.min(h * 0.26, 78), w - side - pad * 3, 24, role, {
      family: ctx.body,
      size: 13,
      weight: 600,
      color: ctx.p.muted,
      letterSpacing: 1.5,
    }),
    rect('Summary divider', x + side + pad * 2, y + h * 0.5, w - side - pad * 3, 1, solid(rgba(ctx.p.ink, 0.14))),
    ...stats.flatMap(([label, value, accent], index) =>
      statBlock(ctx, `Stat ${label}`, x + side + pad * 2 + index * statW, y + h * 0.56, statW - 10, String(label), String(value), Boolean(accent)),
    ),
    text('Summary footer', x + side + pad * 2, y + h - pad - 22, w - side - pad * 3, 22, bowling ? 'SPELL {bowler.overs}-{bowler.maidens}-{bowler.runs}-{bowler.wickets} · ECONOMY {bowler.economy}' : 'PARTNERSHIP {partnership.runs} FROM {partnership.balls} · {batting.short}', {
      family: ctx.body,
      size: 11,
      weight: 500,
      color: rgba(ctx.p.ink, 0.5),
      letterSpacing: 1.4,
    }),
  ];
}

function buildProfile(ctx: BuildCtx, kind: 'player-intro' | 'team-intro' | 'team-compare'): SceneElement[] {
  const { W, H, p } = ctx;
  const isTeam = kind !== 'player-intro';
  const isCompare = kind === 'team-compare';
  const elements: SceneElement[] = [
    rect('Reference stage', 0, 0, W, H, linear(125, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 0.62], [rgba(p.bg, 1), 1]), { role: 'panel' }),
    rect('Top broadcast rule', 0, 0, W, 5, linear(90, [p.accent, 0], [p.accent2, 1]), { role: 'accent' }),
    polygon('Reference shard', W * 0.48, 0, W * 0.22, H, linear(100, [rgba(p.accent, 0.2), 0], [rgba(p.accent, 0.02), 1]), {
      style: { clipPath: 'polygon(28% 0, 100% 0, 72% 100%, 0 100%)' },
    }),
    rect('Bottom rule', 0, H - 5, W, 2, solid(rgba(p.accent2, 0.7))),
    smallLabel(ctx, isCompare ? 'Comparison kicker' : 'Player kicker', W * 0.055, H * 0.09, W * 0.5, isTeam ? 'TEAM · {match.tournament}' : 'PLAYER INTRODUCTION · {featured.teamName}', p.accent, 12),
  ];
  if (isCompare) {
    const homeX = W * 0.055;
    const awayX = W * 0.56;
    const topY = H * 0.18;
    const cardW = W * 0.38;
    elements.push(
      rect('Home compare panel', homeX, topY, cardW, H * 0.64, linear(120, [rgba(p.accent, 0.15), 0], [rgba(p.bgAlt, 0.6), 1]), {
        style: { radii: radii(ctx), strokes: [{ id: 'home-cmp', color: rgba(p.accent, 0.45), width: 1 }] },
      }),
      image('Home compare crest', homeX + cardW / 2 - 70, topY + 36, 140, 140, '{home.logo}'),
      text('Home compare name', homeX + 24, topY + 190, cardW - 48, 62, '{home.name}', { family: ctx.display, size: 40, weight: 700, color: p.ink, align: 'center' }),
      text('Home compare record', homeX + 24, topY + 254, cardW - 48, 24, '{homeStats.won} WINS · {homeStats.points} PTS', { family: ctx.body, size: 12, weight: 600, color: p.muted, align: 'center', letterSpacing: 1.2 }),
      rect('Away compare panel', awayX, topY, cardW, H * 0.64, linear(120, [rgba(p.accent2, 0.15), 0], [rgba(p.bgAlt, 0.6), 1]), {
        style: { radii: radii(ctx), strokes: [{ id: 'away-cmp', color: rgba(p.accent2, 0.45), width: 1 }] },
      }),
      image('Away compare crest', awayX + cardW / 2 - 70, topY + 36, 140, 140, '{away.logo}'),
      text('Away compare name', awayX + 24, topY + 190, cardW - 48, 62, '{away.name}', { family: ctx.display, size: 40, weight: 700, color: p.ink, align: 'center' }),
      text('Away compare record', awayX + 24, topY + 254, cardW - 48, 24, '{awayStats.won} WINS · {awayStats.points} PTS', { family: ctx.body, size: 12, weight: 600, color: p.muted, align: 'center', letterSpacing: 1.2 }),
      text('Versus marker', W * 0.47, topY + H * 0.24, W * 0.06, 60, 'VS', { family: ctx.display, size: 42, weight: 700, color: p.accent, align: 'center' }),
    );
    return elements;
  }
  const portraitW = W * 0.4;
  const portraitX = W - portraitW - W * 0.05;
  elements.push(
    rect('Portrait field', portraitX - 10, H * 0.08, portraitW + 20, H * 0.84, linear(135, [rgba(p.accent, 0.12), 0], [rgba(p.bgAlt, 0.35), 1]), {
      style: { radii: radii(ctx, Math.max(2, ctx.radius - 2)), strokes: [{ id: 'portrait-stroke', color: rgba(p.accent, 0.35), width: 1 }] },
    }),
    image(isTeam ? 'Team crest' : 'Player portrait', portraitX, H * 0.09, portraitW, H * 0.82, isTeam ? '{home.logo}' : '{featured.portrait}', { role: 'portrait' }),
    text('Ghost numeral', W * 0.05, H * 0.16, W * 0.45, H * 0.3, isTeam ? '{home.abbr}' : '{featured.jersey}', {
      family: ctx.numeric,
      size: isTeam ? 140 : 230,
      weight: 700,
      color: rgba(p.accent, 0.12),
      lineHeight: 0.9,
    }),
    text('Profile name', W * 0.055, H * 0.5, W * 0.5, H * 0.16, isTeam ? '{home.name}' : '{featured.name}', {
      family: ctx.display,
      size: isTeam ? 86 : 104,
      weight: 700,
      color: p.ink,
      lineHeight: 0.92,
      letterSpacing: 1,
    }),
    rect('Profile name rule', W * 0.055, H * 0.66, W * 0.18, 4, linear(90, [p.accent, 0], [p.accent2, 1])),
    text('Profile meta', W * 0.055, H * 0.69, W * 0.46, 32, isTeam ? '{match.tournament} · {match.format}' : '{featured.role} · {featured.teamName} · {featured.country}', {
      family: ctx.body,
      size: 17,
      weight: 600,
      color: p.muted,
      letterSpacing: 1.8,
    }),
  );
  const stats = isTeam
    ? [['PLAYED', '{homeStats.played}'], ['WON', '{homeStats.won}'], ['POINTS', '{homeStats.points}'], ['NRR', '{homeStats.nrr}']]
    : [['MATCHES', '{featured.matches}'], ['RUNS', '{featured.runs}'], ['AVERAGE', '{featured.average}'], ['STRIKE RATE', '{featured.sr}']];
  elements.push(
    ...stats.flatMap(([label, value], index) =>
      statBlock(ctx, `Profile stat ${label}`, W * 0.055 + index * W * 0.115, H * 0.8, W * 0.1, label, value, index === stats.length - 1),
    ),
    text('Profile footer', W * 0.055, H * 0.945, W * 0.66, 24, isTeam ? 'RECONSTRUCTED TEAM IDENTITY · {match.venue}' : 'CAREER · BEST {featured.best} · {featured.fifties} FIFTIES · {featured.hundreds} HUNDREDS', {
      family: ctx.body,
      size: 11,
      weight: 500,
      color: rgba(p.ink, 0.48),
      letterSpacing: 1.5,
    }),
  );
  return elements;
}

function buildPlayingXI(ctx: BuildCtx): SceneElement[] {
  const { p } = ctx;
  const x = ctx.geo.x;
  const w = ctx.geo.w;
  const h = Math.max(190, Math.min(ctx.geo.h, ctx.H * 0.42));
  const y = Math.max(0, Math.min(ctx.geo.y, ctx.H - h - 16));
  const pad = Math.round(h * 0.055);
  const leftW = Math.min(w * 0.235, h * 0.82);
  const dividerX = x + leftW;
  const cardsX = dividerX + pad * 0.9;
  const cardsW = x + w - pad - cardsX;
  const cols = 6;
  const gap = Math.max(5, Math.round(w * 0.004));
  const cardW = (cardsW - gap * (cols - 1)) / cols;
  const cardH = (h - pad * 2 - gap) / 2;
  const accent = p.accent;
  const elements: SceneElement[] = [
    rect('XI panel', x, y, w, h, linear(112, [rgba(p.bg, 0.985), 0], [rgba(p.bgAlt, 0.985), 1]), {
      role: 'panel',
      style: {
        radii: radii(ctx, 10),
        strokes: [{ id: 'xi-panel-edge', color: rgba(p.ink, 0.16), width: 1 }],
        shadow: { x: 0, y: 20, blur: 55, spread: -16, color: 'rgba(0,0,0,0.52)' },
      },
    }),
    rect('XI neon edge', x + 1, y + 1, w - 2, h - 2, solid('transparent'), {
      style: { radii: radii(ctx, 9), strokes: [{ id: 'xi-neon', color: rgba(accent, 0.7), width: 2 }] },
    }),
    rect('XI top neon rule', x, y, w, 5, linear(90, [p.accent2, 0], [accent, 0.45], [p.accent2, 1]), { role: 'accent' }),
    rect('XI bottom neon rule', x, y + h - 3, w, 3, linear(90, [rgba(accent, 0.3), 0], [rgba(p.accent2, 0.8), 1])),
    rect('XI team field', x + pad, y + pad, leftW - pad * 1.4, h - pad * 2, linear(135, [rgba(accent, 0.18), 0], [rgba(p.bgAlt, 0.4), 1]), {
      style: { radii: radii(ctx, 6), strokes: [{ id: 'xi-team-stroke', color: rgba(accent, 0.36), width: 1 }] },
    }),
    image('XI team crest', x + pad + 10, y + pad + 12, Math.min(82, h * 0.36), Math.min(82, h * 0.36), '{batting.logo}'),
    smallLabel(ctx, 'XI team label', x + pad + 20, y + pad + Math.min(80, h * 0.34) + 16, leftW - pad * 2, 'TEAM', accent, 10),
    text('XI team name', x + pad + 12, y + pad + Math.min(80, h * 0.34) + 30, leftW - pad * 2 - 10, Math.min(46, h * 0.2), '{batting.short}', {
      family: ctx.display,
      size: Math.round(Math.min(42, h * 0.17)),
      weight: 700,
      color: p.ink,
      letterSpacing: 1.4,
    }),
    text('XI title', x + pad + 12, y + h - pad - Math.min(54, h * 0.19), leftW - pad * 2, Math.min(54, h * 0.19), 'PLAYING XI', {
      family: ctx.display,
      size: Math.round(Math.min(34, h * 0.15)),
      weight: 700,
      color: accent,
      letterSpacing: 1.6,
      align: 'left',
    }),
    rect('XI divider', dividerX, y + pad, 2, h - pad * 2, linear(180, [rgba(accent, 0.9), 0], [rgba(p.accent2, 0.55), 0.55], [rgba(accent, 0.12), 1])),
    rect('XI footer rule', x + pad, y + h - 22, leftW - pad * 2, 2, solid(rgba(accent, 0.8))),
  ];
  for (let i = 0; i < 11; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cardX = cardsX + col * (cardW + gap);
    const cardY = y + pad + row * (cardH + gap);
    const number = String(i + 1).padStart(2, '0');
    elements.push(
      rect(`XI card ${i + 1}`, cardX, cardY, cardW, cardH, linear(120, [rgba(p.ink, 0.05), 0], [rgba(accent, 0.055), 1]), {
        role: 'row',
        style: {
          radii: radii(ctx, 4),
          strokes: [{ id: `xi-card-edge-${i + 1}`, color: rgba(p.ink, 0.12), width: 1 }],
        },
      }),
      rect(`XI card accent ${i + 1}`, cardX, cardY + 8, 3, cardH - 16, solid(i % 2 === 0 ? accent : p.accent2)),
      text(`XI card number ${i + 1}`, cardX + 10, cardY + 7, cardW * 0.28, Math.min(30, cardH * 0.3), number, {
        family: ctx.numeric,
        size: Math.round(Math.min(26, cardH * 0.24)),
        weight: 700,
        color: i % 2 === 0 ? accent : p.accent2,
      }),
      text(`XI card role ${i + 1}`, cardX + cardW - Math.min(50, cardW * 0.34) - 5, cardY + 9, Math.min(50, cardW * 0.34), 14, `{battingXI.${i}.role}`, {
        family: ctx.body,
        size: 8,
        weight: 600,
        color: rgba(p.ink, 0.5),
        letterSpacing: 0.6,
        align: 'right',
      }),
      text(`XI card player ${i + 1}`, cardX + 10, cardY + cardH * 0.38, cardW - 20, cardH * 0.42, `{battingXI.${i}.name}`, {
        family: ctx.display,
        size: Math.round(Math.max(9, Math.min(17, cardH * 0.16))),
        weight: 600,
        color: p.ink,
        letterSpacing: 0.2,
        lineHeight: 1.02,
      }),
      text(`XI card meta ${i + 1}`, cardX + 10, cardY + cardH - 19, cardW - 20, 12, `{battingXI.${i}.country}`, {
        family: ctx.body,
        size: 7.5,
        weight: 500,
        color: rgba(p.ink, 0.42),
        letterSpacing: 0.7,
      }),
    );
  }
  return elements;
}

function buildTable(ctx: BuildCtx, kind: 'points-table' | 'playing-xi'): SceneElement[] {
  const { W, H, p } = ctx;
  const elements: SceneElement[] = [
    rect('Table stage', 0, 0, W, H, linear(118, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    rect('Table top rule', 0, 0, W, 5, linear(90, [p.accent, 0], [p.accent2, 1]), { role: 'accent' }),
    smallLabel(ctx, 'Table kicker', 0, H * 0.07, W, kind === 'points-table' ? 'GROUP STAGE · MATCH CENTRE' : 'PLAYING XI · {match.tournament}', p.accent, 11, 'center'),
    text('Table title', 0, H * 0.1, W, H * 0.08, kind === 'points-table' ? 'POINTS TABLE' : 'PLAYING XI', {
      family: ctx.display,
      size: 58,
      weight: 700,
      color: p.ink,
      align: 'center',
      letterSpacing: 3.5,
    }),
  ];
  if (kind === 'points-table') {
    const x = W * 0.12;
    const y = H * 0.23;
    const w = W * 0.76;
    const rowH = H * 0.105;
    elements.push(
      rect('Table body', x, y, w, rowH * 5 + 44, solid(rgba(p.bgAlt, 0.68)), {
        style: { radii: radii(ctx), strokes: [{ id: 'table-body', color: rgba(p.ink, 0.14), width: 1 }] },
      }),
      rect('Table header rule', x + 16, y + 36, w - 32, 1, solid(rgba(p.accent, 0.6))),
    );
    ['TEAM', 'P', 'W', 'L', 'NR', 'PTS', 'NRR'].forEach((label, index) => {
      const colX = index === 0 ? x + 58 : x + w * (0.43 + (index - 1) * 0.085);
      const colW = index === 0 ? w * 0.34 : w * 0.085;
      elements.push(text(`Column ${label}`, colX, y + 8, colW, 18, label, { family: ctx.body, size: 10, weight: 700, color: p.muted, letterSpacing: 1.6, align: index === 0 ? 'left' : 'center' }));
    });
    for (let i = 0; i < 5; i += 1) {
      const rowY = y + 44 + i * rowH;
      elements.push(
        rect(`Row background ${i + 1}`, x + 8, rowY, w - 16, rowH - 6, solid(i === 0 ? rgba(p.accent, 0.12) : rgba(p.ink, i % 2 ? 0.025 : 0.045)), {
          role: 'row',
          style: i === 0 ? { radii: [3, 3, 3, 3], strokes: [{ id: 'lead-row', color: rgba(p.accent, 0.35), width: 1 }] } : undefined,
        }),
        text(`Position ${i + 1}`, x + 18, rowY + rowH * 0.25, 30, 24, String(i + 1).padStart(2, '0'), { family: ctx.numeric, size: 17, weight: 700, color: i < 2 ? p.accent : p.muted, align: 'center' }),
        text(`Team ${i + 1}`, x + 58, rowY + rowH * 0.15, w * 0.32, rowH * 0.4, `{points.${i}.team}`, { family: ctx.display, size: 25, weight: 600, color: p.ink, letterSpacing: 1 }),
        text(`Team full ${i + 1}`, x + 58, rowY + rowH * 0.55, w * 0.32, 18, `{points.${i}.fullName}`, { family: ctx.body, size: 10, weight: 500, color: p.muted, letterSpacing: 0.5 }),
      );
      [2, 3, 4, 5, 6, 7].forEach((field, index) => {
        const key = ['played', 'won', 'lost', 'noResult', 'points', 'nrr'][index];
        const colX = x + w * (0.43 + index * 0.085);
        elements.push(text(`Cell ${key} ${i + 1}`, colX, rowY + rowH * 0.28, w * 0.085, 26, `{points.${i}.${key}}`, { family: key === 'nrr' || key === 'points' ? ctx.numeric : ctx.body, size: key === 'points' ? 23 : 16, weight: key === 'points' ? 700 : 500, color: key === 'points' ? (i < 2 ? p.accent : p.ink) : p.ink, align: 'center' }));
      });
    }
    elements.push(text('Table legend', 0, H * 0.92, W, 24, 'TOP TWO QUALIFY · NRR = NET RUN RATE · UPDATED AFTER EVERY MATCH', { family: ctx.body, size: 10, weight: 500, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 1.8 }));
    return elements;
  }
  const colW = W * 0.42;
  [0, 1].forEach((side) => {
    const colX = side === 0 ? W * 0.055 : W * 0.525;
    const team = side === 0 ? '{home.name}' : '{away.name}';
    const color = side === 0 ? p.accent : p.accent2;
    elements.push(
      rect(`Squad column ${side + 1}`, colX, H * 0.23, colW, H * 0.66, linear(120, [rgba(color, 0.12), 0], [rgba(p.bgAlt, 0.55), 1]), {
        style: { radii: radii(ctx), strokes: [{ id: `squad-col-${side}`, color: rgba(color, 0.38), width: 1 }] },
      }),
      text(`Squad team ${side + 1}`, colX + 24, H * 0.25, colW - 48, 44, team, { family: ctx.display, size: 30, weight: 700, color: p.ink, letterSpacing: 1 }),
    );
    for (let i = 0; i < 6; i += 1) {
      const rowY = H * 0.33 + i * H * 0.085;
      elements.push(
        rect(`Squad row rule ${side + 1}-${i + 1}`, colX + 24, rowY, colW - 48, 1, solid(rgba(p.ink, 0.1))),
        text(`Squad player ${side + 1}-${i + 1}`, colX + 24, rowY + 8, colW * 0.58, 28, `{${side === 0 ? 'homeXI' : 'awayXI'}.${i}.name}`, { family: ctx.display, size: 20, weight: 600, color: p.ink }),
        text(`Squad role ${side + 1}-${i + 1}`, colX + colW * 0.64, rowY + 12, colW * 0.26, 20, `{${side === 0 ? 'homeXI' : 'awayXI'}.${i}.role}`, { family: ctx.body, size: 10, weight: 500, color: p.muted, letterSpacing: 0.8 }),
        text(`Squad number ${side + 1}-${i + 1}`, colX + colW - 58, rowY + 10, 28, 20, `{${side === 0 ? 'homeXI' : 'awayXI'}.${i}.jersey}`, { family: ctx.numeric, size: 12, weight: 600, color: color, align: 'right' }),
      );
    }
  });
  return elements;
}

function buildTossInfo(ctx: BuildCtx, kind: 'toss' | 'match-info'): SceneElement[] {
  const { W, H, p } = ctx;
  if (kind === 'toss') {
    return [
      rect('Toss stage', 0, 0, W, H, radial([rgba(p.accent, 0.2), 0], [rgba(p.bg, 0.98), 0.6], [rgba(p.bg, 1), 1]), { role: 'panel' }),
      rect('Toss top rule', 0, 0, W, 5, solid(p.accent)),
      image('Home toss crest', W * 0.18, H * 0.2, 240, 240, '{home.logo}'),
      image('Away toss crest', W * 0.72 - 240, H * 0.2, 240, 240, '{away.logo}'),
      text('Toss versus', W * 0.44, H * 0.28, W * 0.12, 70, 'VS', { family: ctx.display, size: 48, weight: 700, color: p.accent, align: 'center' }),
      smallLabel(ctx, 'Toss kicker', 0, H * 0.52, W, 'TOSS · {match.format}', p.accent2, 12, 'center'),
      text('Toss title', 0, H * 0.55, W, 100, 'TOSS', { family: ctx.display, size: 76, weight: 700, color: p.ink, align: 'center', letterSpacing: 5 }),
      text('Toss result', W * 0.1, H * 0.68, W * 0.8, 50, '{match.toss}', { family: ctx.body, size: 22, weight: 600, color: p.ink, align: 'center', letterSpacing: 1.5 }),
      text('Toss venue', 0, H * 0.86, W, 24, '{match.venue} · {match.date}', { family: ctx.body, size: 11, weight: 500, color: p.muted, align: 'center', letterSpacing: 2 }),
    ];
  }
  const rows = [
    ['TOURNAMENT', '{match.tournament}'],
    ['FORMAT', '{match.format}'],
    ['VENUE', '{match.venue} · {match.city}'],
    ['DATE', '{match.date}'],
    ['STATUS', '{match.status}'],
    ['PITCH', '{match.pitch}'],
  ];
  return [
    rect('Info stage', 0, 0, W, H, linear(120, [rgba(p.bg, 0.98), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    rect('Info accent rule', 0, 0, W, 5, linear(90, [p.accent, 0], [p.accent2, 1])),
    smallLabel(ctx, 'Info kicker', W * 0.08, H * 0.16, W * 0.5, 'MATCH INFORMATION', p.accent, 12),
    text('Info title', W * 0.08, H * 0.19, W * 0.68, 100, '{home.name} vs {away.name}', { family: ctx.display, size: 54, weight: 700, color: p.ink, letterSpacing: 1 }),
    rect('Info divider', W * 0.08, H * 0.35, W * 0.5, 2, solid(rgba(p.accent, 0.7))),
    ...rows.flatMap(([label, value], index) => [
      text(`Info label ${label}`, W * 0.08, H * 0.42 + index * H * 0.075, W * 0.18, 20, label, { family: ctx.body, size: 10, weight: 700, color: p.accent, letterSpacing: 2 }),
      text(`Info value ${label}`, W * 0.27, H * 0.408 + index * H * 0.075, W * 0.55, 30, value, { family: ctx.body, size: 18, weight: 500, color: p.ink, letterSpacing: 0.7 }),
    ]),
    image('Info team crest', W * 0.84, H * 0.12, 220, 220, '{home.logo}'),
    text('Info footer', W * 0.08, H * 0.92, W * 0.72, 22, 'LIVE FROM {match.venue} · {match.status}', { family: ctx.body, size: 10, weight: 500, color: muted(ctx), letterSpacing: 1.8 }),
  ];
}

function muted(ctx: BuildCtx) {
  return rgba(ctx.p.ink, 0.5);
}

function buildFullScreen(ctx: BuildCtx, kind: GraphicKey): SceneElement[] {
  const { W, H, p } = ctx;
  const isEvent = kind.startsWith('event-');
  const eventWord = kind === 'event-four' ? 'FOUR' : kind === 'event-six' ? 'SIX' : kind === 'event-wicket' ? 'WICKET' : kind === 'event-milestone' ? 'MILESTONE' : 'REPLAY';
  const accents: Record<string, string> = { 'event-four': p.accent2, 'event-six': p.accent, 'event-wicket': '#ff3b46', 'event-milestone': '#f5c451' };
  const accent = isEvent ? accents[kind] ?? p.accent : p.accent;
  const title = isEvent
    ? eventWord
    : kind === 'replay'
      ? 'REPLAY'
      : kind === 'match-result'
        ? 'MATCH RESULT'
        : kind === 'innings-break'
          ? 'INNINGS BREAK'
          : 'STRATEGIC TIMEOUT';
  const titleSize = kind === 'event-wicket' ? 210 : kind === 'event-milestone' ? 170 : kind === 'replay' ? 180 : kind === 'event-four' || kind === 'event-six' ? 240 : 100;
  const kicker = isEvent
    ? '{event.kicker}'
    : kind === 'replay'
      ? 'MATCH REPLAY · {match.tournament}'
      : kind === 'match-result'
        ? 'RESULT · {match.result}'
        : kind === 'innings-break'
          ? '{match.inningsLabel} COMPLETE'
          : 'TACTICAL BREAK · {match.format}';
  const name = isEvent ? '{event.player}' : kind === 'replay' ? '{event.player}' : kind === 'match-result' ? '{match.winner}' : '{home.short} vs {away.short}';
  const detail = isEvent
    ? '{event.subtitle} · {event.detail}'
    : kind === 'replay'
      ? '{event.subtitle} · {event.detail}'
      : kind === 'match-result'
        ? '{home.score} ({home.overs}) · {away.score} ({away.overs})'
        : '{match.equation}';
  const x = ctx.geo.x;
  const y = ctx.geo.y;
  const w = ctx.geo.w;
  const h = ctx.geo.h;
  const elements: SceneElement[] = [
    rect('Full screen backdrop', 0, 0, W, H, radial([rgba(accent, isEvent ? 0.28 : 0.2), 0], [rgba(p.bg, 0.96), 0.56], [rgba(p.bg, 1), 1]), { role: 'panel' }),
    rect('Top accent band', 0, 0, W, 6, linear(90, [accent, 0], [p.accent2, 1]), { role: 'accent' }),
    rect('Bottom accent band', 0, H - 4, W, 2, solid(rgba(accent, 0.7)), { role: 'line' }),
    polygon('Full screen shard left', -W * 0.04, 0, W * 0.34, H, linear(110, [rgba(accent, 0.19), 0], [rgba(accent, 0), 1]), {
      style: { clipPath: 'polygon(0 0, 72% 0, 38% 100%, 0 100%)' },
    }),
    polygon('Full screen shard right', W * 0.72, 0, W * 0.32, H, linear(250, [rgba(accent, 0.13), 0], [rgba(accent, 0), 1]), {
      style: { clipPath: 'polygon(38% 0, 100% 0, 100% 100%, 0 100%)' },
    }),
    path('Reference curve', 0, H * 0.52, W, H * 0.48, `M0 ${H * 0.28} C ${W * 0.24} ${H * 0.02}, ${W * 0.58} ${H * 0.54}, ${W} ${H * 0.16} L ${W} ${H} L 0 ${H} Z`, {
      role: 'background',
      fill: linear(90, [rgba(accent, 0.08), 0], [rgba(accent, 0), 1]),
      style: { opacity: 0.65 },
    }),
    text('Ghost title', x - 6, y - 14, w, h * 0.7, title, {
      family: ctx.display,
      size: Math.round(titleSize * 1.42),
      weight: 700,
      color: rgba(accent, 0.055),
      letterSpacing: -3,
      lineHeight: 0.8,
    }),
    smallLabel(ctx, 'Full screen kicker', x + 10, y + 6, w * 0.7, kicker, accent, 13),
    text('Full screen title', x, y + 34, w, h * 0.42, title, {
      family: ctx.display,
      size: Math.round(Math.min(titleSize, h * 0.38)),
      weight: 700,
      color: p.ink,
      letterSpacing: 2,
      lineHeight: 0.86,
    }),
    rect('Title accent rule', x + 8, y + h * 0.45, Math.max(120, w * 0.18), 4, solid(accent)),
    text('Full screen name', x + 8, y + h * 0.5, w * 0.72, Math.min(70, h * 0.16), name, {
      family: ctx.display,
      size: Math.round(Math.min(kind === 'event-wicket' ? 58 : 48, h * 0.12)),
      weight: 600,
      color: p.ink,
      letterSpacing: 1,
    }),
    text('Full screen detail', x + 8, y + h * 0.68, w * 0.7, 28, detail, {
      family: ctx.body,
      size: 14,
      weight: 500,
      color: p.muted,
      letterSpacing: 1.5,
    }),
    text('Full screen footer', x + 8, y + h * 0.86, w * 0.68, 22, '{match.venue} · {match.format} · {match.status}', {
      family: ctx.body,
      size: 10,
      weight: 500,
      color: rgba(p.ink, 0.45),
      letterSpacing: 1.8,
    }),
    image('Full screen crest', W - 270, H * 0.12, 190, 190, '{home.logo}'),
  ];
  if (kind === 'replay') {
    elements.push(
      circle('Replay play disc', W * 0.56, H * 0.48, 74, solid(accent), { style: { radii: [37, 37, 37, 37] } }),
      triangle('Replay play triangle', W * 0.56 + 28, H * 0.48 + 22, 26, 30, solid(p.bg), { rotation: 90 }),
      rect('Replay progress track', x + 8, y + h * 0.82, w * 0.52, 4, solid(rgba(p.ink, 0.18))),
      rect('Replay progress fill', x + 8, y + h * 0.82, w * 0.32, 4, solid(accent)),
    );
  }
  if (kind === 'event-six') {
    for (let i = 0; i < 6; i += 1) {
      elements.push(
        rect(`Burst ray ${i}`, W / 2 - 6, H * 0.08, 12, H * 0.42, linear(180, [rgba(accent, 0.6), 0], [rgba(accent, 0), 1]), {
          rotation: -54 + i * 22,
          style: { clipPath: 'polygon(40% 0, 60% 0, 100% 100%, 0 100%)' },
        }),
      );
    }
  }
  if (kind === 'event-milestone') {
    elements.push(
      ellipse('Milestone ring 1', W * 0.3, H * 0.1, W * 0.4, W * 0.4, solid('transparent'), { style: { strokes: [{ id: 'ml1', color: rgba(accent, 0.3), width: 2 }] } }),
      ellipse('Milestone ring 2', W * 0.35, H * 0.16, W * 0.3, W * 0.3, solid('transparent'), { style: { strokes: [{ id: 'ml2', color: rgba(accent, 0.5), width: 1 }] } }),
    );
  }
  if (kind === 'match-result' || kind === 'innings-break' || kind === 'strategic-timeout') {
    elements.push(
      text('Score line', x, y + h * 0.34, w, 70, '{home.score}  ·  {away.score}', {
        family: ctx.numeric,
        size: 38,
        weight: 700,
        color: accent,
        letterSpacing: 1,
      }),
    );
  }
  return elements;
}

function buildExactTickerGraphic(theme: Theme, analysis: ReferenceAnalysis, options: ReconstructionOptions): Graphic {
  const kind = isGraphicKind(analysis.kind) ? analysis.kind : 'scoreboard';
  beginGraphic(kind);
  const W = options.canvasWidth;
  const H = options.canvasHeight;
  const graphic: Graphic = {
    id: `graphic-${theme.id}-${kind}-exact`,
    key: kind,
    name: GRAPHIC_LABELS[kind],
    category: 'Match graphics',
    width: W,
    height: H,
    background: null,
    elements: [
      image('Exact reference ticker', 0, 0, W, H, options.exactImage!, {
        role: 'panel',
        style: { whiteSpace: 'nowrap' },
      }),
    ],
    animations: [],
    duration: 4.2,
    fps: 60,
    preset: 'exact-reference',
    description: 'Pixel-exact ticker crop from the uploaded reference. The remaining theme graphics are editable vector layouts.',
    behavior: 'persistent',
  };
  return generateGraphicMotion(graphic, { autoOut: false });
}

function buildReconstructionGraphic(theme: Theme, analysis: ReferenceAnalysis, options: ReconstructionOptions): Graphic {
  const kind = isGraphicKind(analysis.kind) ? analysis.kind : 'scoreboard';
  beginGraphic(kind);
  const ctx = ctxFor(theme, analysis, options);
  let elements: SceneElement[];
  if (kind === 'scoreboard' || kind === 'compact-scoreboard') elements = buildBar(ctx, kind === 'compact-scoreboard');
  else if (kind === 'batting-summary' || kind === 'bowling-summary') elements = buildSummary(ctx, kind === 'bowling-summary');
  else if (kind === 'player-intro' || kind === 'team-intro' || kind === 'team-compare') elements = buildProfile(ctx, kind);
  else if (kind === 'points-table') elements = buildTable(ctx, 'points-table');
  else if (kind === 'playing-xi') elements = buildPlayingXI(ctx);
  else if (kind === 'toss' || kind === 'match-info') elements = buildTossInfo(ctx, kind);
  else elements = buildFullScreen(ctx, kind);

  const duration = kind === 'scoreboard' || kind === 'compact-scoreboard' ? 4.2 : kind === 'event-six' ? 4.4 : kind === 'player-intro' ? 4.6 : 4;
  const persistent = kind === 'scoreboard' || kind === 'compact-scoreboard' || kind === 'batting-summary' || kind === 'bowling-summary';
  const graphic: Graphic = {
    id: `graphic-${theme.id}-${kind}`,
    key: kind,
    name: GRAPHIC_LABELS[kind],
    category: kind.startsWith('event') ? 'Match events' : kind === 'points-table' ? 'Standings' : 'Match graphics',
    width: 1920,
    height: 1080,
    background: null,
    elements,
    animations: [],
    duration,
    fps: 60,
    preset: 'reference-reconstruction',
    description: `${GRAPHIC_LABELS[kind]} reconstructed from ${analysis.referenceId} with ${elements.length} editable layers. Provider: ${analysis.provider}.`,
    behavior: persistent ? 'persistent' : 'one-shot',
  };
  return generateGraphicMotion(graphic, { autoOut: !persistent });
}

/* ------------------------------------------------------------------ */
/* Reference media analysis helpers (pure)                             */
/* ------------------------------------------------------------------ */

export function estimatePaletteFromRgb(values: Array<{ color: string; count: number }>): PaletteSwatch[] {
  return values
    .map((value) => ({ color: normalizeHex(value.color), population: value.count }))
    .sort((a, b) => b.population - a.population)
    .slice(0, 10);
}

export function fontPairingLabel(id: string): string {
  return FONT_PAIRINGS.find((pair) => pair.id === id)?.label ?? 'Match the reference';
}

export function imageSizeForCanvas(width: number, height: number): { width: number; height: number } {
  const aspect = width / Math.max(1, height);
  if (Math.abs(aspect - 16 / 9) < 0.02) return { width: 1920, height: 1080 };
  if (aspect > 1) return { width: 1920, height: Math.round(1920 / aspect) };
  return { width: Math.round(1080 * aspect), height: 1080 };
}
