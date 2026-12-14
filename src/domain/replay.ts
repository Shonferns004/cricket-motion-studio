import type { AnimationTrack, Graphic, GraphicKey, Paint, SceneElement, Theme } from './types';
import { GRAPHIC_LABELS } from './types';
import {
  circle,
  fontOf,
  image,
  kf,
  linear,
  path,
  radial,
  rect,
  rgba,
  solid,
  text,
  track,
  triangle,
} from './scene';

/* ------------------------------------------------------------------ */
/* Replay identity                                                     */
/* ------------------------------------------------------------------ */

/**
 * The replay stinger keeps a signature silver-plate / orange-icon language.
 * Panels inherit the theme accent and field so a stinger still belongs to the
 * package, while the plate and replay icon stay consistent across themes.
 */
interface ReplayPalette {
  field: string;
  fieldAlt: string;
  teal: string;
  tealSoft: string;
  tealDeep: string;
  silver: string;
  silverAlt: string;
  plateInk: string;
  orange: string;
  ink: string;
  muted: string;
}

function replayPalette(theme: Theme): ReplayPalette {
  const p = theme.palette;
  return {
    field: p.bg,
    fieldAlt: p.bgAlt,
    teal: p.accent,
    tealSoft: rgba(p.accent, 0.55),
    tealDeep: rgba(p.accent, 0.2),
    silver: '#f4f6f7',
    silverAlt: rgba('#f4f6f7', 0.72),
    plateInk: p.bg,
    orange: p.accent2,
    ink: p.ink,
    muted: p.muted,
  };
}

function panelShadow(color: string): SceneElement['style'] {
  return {
    shadow: { x: 0, y: 26, blur: 70, spread: -18, color },
  };
}

function silverPlate(c: ReplayPalette): Paint {
  return linear(92, [c.silver, 0], [c.silverAlt, 0.46], ['#ffffff', 0.62], [c.silverAlt, 1]);
}

/** Corners cut like a broadcast plate rather than a rounded web card. */
const PLATE_CLIP = 'polygon(2.2% 0, 100% 0, 97.8% 100%, 0 100%)';
const EDGE_CLIP = 'polygon(38% 0, 100% 0, 62% 100%, 0 100%)';
const FIELD_A_CLIP = 'polygon(0 0, 74% 0, 52% 100%, 0 100%)';
const FIELD_B_CLIP = 'polygon(18% 0, 100% 0, 82% 100%, 0 100%)';

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function edgeBracket(name: string, x: number, y: number, size: number, color: string, flip = false): SceneElement {
  return path(name, x, y, size, size, 'M2 178V2h176 M22 178V22h156', {
    rotation: flip ? 180 : 0,
    dynamicColor: false,
    style: {
      fill: solid('transparent'),
      strokes: [{ id: `${name}-stroke`, color, width: 2, opacity: 0.7 }],
    },
  });
}

function playGlyph(c: ReplayPalette, x: number, y: number, size: number, ink: string) {
  const disc = circle('Replay play disc', x, y, size, solid(c.orange), {
    dynamicColor: false,
    style: {
      shadow: { x: 0, y: 14, blur: 42, spread: -8, color: rgba(c.orange, 0.55) },
      strokes: [{ id: 'replay-disc-ring', color: rgba('#ffffff', 0.38), width: 2 }],
    },
  });
  const glyph = triangle('Replay play glyph', x + size * 0.36, y + size * 0.28, size * 0.28, size * 0.44, solid(ink), {
    rotation: 90,
    dynamicColor: false,
  });
  return { disc, glyph };
}

function lightSweep(name: string, c: ReplayPalette, x: number, y: number, w: number, h: number): SceneElement {
  return rect(name, x, y, w, h, linear(90, [rgba('#ffffff', 0), 0], [rgba('#ffffff', 0.42), 0.5], [rgba('#ffffff', 0), 1]), {
    rotation: -12,
    dynamicColor: false,
    style: {
      blur: 6,
      blendMode: 'screen',
      clipPath: 'polygon(22% 0, 100% 0, 78% 100%, 0 100%)',
    },
  });
}

/* ------------------------------------------------------------------ */
/* Replay IN                                                           */
/* ------------------------------------------------------------------ */

function replayIn(theme: Theme): { elements: SceneElement[]; animations: AnimationTrack[] } {
  const c = replayPalette(theme);
  const display = fontOf(theme, 'display');
  const body = fontOf(theme, 'body');
  const glyph = playGlyph(c, 1592, 470, 132, c.plateInk);

  const fieldA = rect('Replay IN · teal field', -80, 0, 1320, 1080, linear(104, [rgba(c.teal, 0.96), 0], [rgba(c.teal, 0.62), 0.52], [rgba(c.teal, 0.08), 1]), {
    role: 'panel',
    clipPath: FIELD_A_CLIP,
    dynamicColor: false,
  });
  const fieldB = rect('Replay IN · teal field deep', 600, 0, 900, 1080, linear(102, [rgba(c.teal, 0.58), 0], [rgba(c.teal, 0.12), 1]), {
    role: 'accent',
    clipPath: FIELD_B_CLIP,
    dynamicColor: false,
  });
  const base = rect('Replay IN · coverage base', 0, 0, 1920, 1080, linear(118, [c.field, 0], [c.fieldAlt, 0.54], [c.field, 1]), {
    role: 'background',
    dynamicColor: false,
  });
  const glow = rect('Replay IN · accent glow', 0, 0, 1920, 1080, radial([rgba(c.teal, 0.46), 0], [rgba(c.teal, 0.12), 0.55], [rgba(c.field, 0), 1]), {
    dynamicColor: false,
  });
  const plate = rect('Replay IN · silver plate', 620, 414, 1180, 246, silverPlate(c), {
    role: 'panel',
    clipPath: PLATE_CLIP,
    dynamicColor: false,
    style: {
      ...panelShadow('rgba(0,0,0,0.55)'),
      strokes: [{ id: 'replay-plate-edge', color: rgba('#ffffff', 0.55), width: 1 }],
    },
  });
  const plateEdge = rect('Replay IN · orange plate edge', 592, 414, 30, 246, solid(c.orange), {
    role: 'accent',
    clipPath: EDGE_CLIP,
    dynamicColor: false,
  });
  const kicker = text('Replay IN · kicker', 700, 360, 980, 32, 'MATCH REPLAY · {match.tournament}', {
    family: body,
    size: 16,
    weight: 700,
    color: rgba(c.ink, 0.82),
    letterSpacing: 5,
    dynamicColor: false,
  });
  const title = text('Replay IN · REPLAY title', 690, 434, 860, 196, 'REPLAY', {
    family: display,
    size: 142,
    weight: 800,
    italic: true,
    color: c.plateInk,
    letterSpacing: 6,
    dynamicColor: false,
  });
  const subline = text('Replay IN · subline', 700, 696, 900, 28, 'WATCH THE MOMENT AGAIN', {
    family: body,
    size: 15,
    weight: 600,
    color: rgba(c.ink, 0.6),
    letterSpacing: 5,
    dynamicColor: false,
  });
  const matchup = text('Replay IN · matchup', 700, 736, 900, 30, '{home.short}  ·  {away.short}  ·  {match.format}', {
    family: body,
    size: 15,
    weight: 600,
    color: c.ink,
    letterSpacing: 3,
  });
  const sweep = lightSweep('Replay IN · light sweep', c, 540, 424, 170, 226);

  const elements: SceneElement[] = [
    base,
    glow,
    fieldA,
    fieldB,
    plateEdge,
    plate,
    edgeBracket('Replay IN · corner top', 92, 92, 190, rgba(c.teal, 0.9)),
    edgeBracket('Replay IN · corner bottom', 1638, 798, 190, rgba(c.teal, 0.9), true),
    kicker,
    title,
    subline,
    matchup,
    sweep,
    glyph.disc,
    glyph.glyph,
  ];

  const out = (el: SceneElement, frames: ReturnType<typeof kf>[]) => track(el, `Replay IN · ${el.name}`, frames);
  const exitX = 2320;
  const animations: AnimationTrack[] = [
    out(base, [
      kf(0, { x: 0, y: 0, opacity: 0, scale: 1.03 }, 'none'),
      kf(0.24, { x: 0, y: 0, opacity: 1, scale: 1 }, 'power2.out'),
      kf(2.5, { x: 0, y: 0, opacity: 1, scale: 1 }, 'none'),
      kf(3.18, { x: exitX, y: 0, opacity: 1, scale: 1 }, 'power3.in'),
    ]),
    out(glow, [
      kf(0, { opacity: 0 }, 'none'),
      kf(0.5, { opacity: 1 }, 'power2.out'),
      kf(2.45, { opacity: 1 }, 'none'),
      kf(2.95, { opacity: 0 }, 'power2.in'),
    ]),
    out(fieldA, [
      kf(0, { x: -1380, opacity: 0 }, 'none'),
      kf(0.08, { x: -1380, opacity: 1 }, 'none'),
      kf(0.62, { x: -80, opacity: 1 }, 'power4.out'),
      kf(2.46, { x: -80, opacity: 1 }, 'none'),
      kf(3.02, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(fieldB, [
      kf(0, { x: 1500, opacity: 0 }, 'none'),
      kf(0.18, { x: 1500, opacity: 1 }, 'none'),
      kf(0.78, { x: 600, opacity: 1 }, 'power4.out'),
      kf(2.5, { x: 600, opacity: 1 }, 'none'),
      kf(3.06, { x: exitX + 160, opacity: 1 }, 'power3.in'),
    ]),
    out(plateEdge, [
      kf(0, { x: 2300, opacity: 0 }, 'none'),
      kf(0.26, { x: 2300, opacity: 1 }, 'none'),
      kf(0.9, { x: 592, opacity: 1 }, 'power4.out'),
      kf(2.36, { x: 592, opacity: 1 }, 'none'),
      kf(2.92, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(plate, [
      kf(0, { x: 2280, opacity: 0 }, 'none'),
      kf(0.22, { x: 2280, opacity: 1 }, 'none'),
      kf(0.86, { x: 620, opacity: 1 }, 'power4.out'),
      kf(2.34, { x: 620, opacity: 1 }, 'none'),
      kf(2.9, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(kicker, [
      kf(0.42, { x: 700, y: 382, opacity: 0 }, 'none'),
      kf(0.78, { x: 700, y: 360, opacity: 1 }, 'power3.out'),
      kf(2.28, { x: 700, y: 360, opacity: 1 }, 'none'),
      kf(2.82, { x: 2100, y: 360, opacity: 0 }, 'power2.in'),
    ]),
    out(title, [
      kf(0.5, { x: 690, y: 486, opacity: 0, scale: 0.9, blur: 10 }, 'none'),
      kf(0.94, { x: 690, y: 434, opacity: 1, scale: 1.02, blur: 0 }, 'power4.out'),
      kf(1.08, { x: 690, y: 434, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
      kf(2.26, { x: 690, y: 434, opacity: 1, scale: 1 }, 'none'),
      kf(2.78, { x: 2140, y: 434, opacity: 0, scale: 1 }, 'power2.in'),
    ]),
    out(subline, [
      kf(0.9, { x: 700, y: 714, opacity: 0 }, 'none'),
      kf(1.16, { x: 700, y: 696, opacity: 1 }, 'power3.out'),
      kf(2.24, { x: 700, y: 696, opacity: 1 }, 'none'),
      kf(2.74, { x: 2060, y: 696, opacity: 0 }, 'power2.in'),
    ]),
    out(matchup, [
      kf(1.04, { x: 700, y: 750, opacity: 0 }, 'none'),
      kf(1.3, { x: 700, y: 736, opacity: 1 }, 'power3.out'),
      kf(2.22, { x: 700, y: 736, opacity: 1 }, 'none'),
      kf(2.72, { x: 2030, y: 736, opacity: 0 }, 'power2.in'),
    ]),
    out(sweep, [
      kf(0.92, { x: 540, opacity: 0 }, 'none'),
      kf(1.04, { x: 620, opacity: 0.9 }, 'power2.out'),
      kf(1.62, { x: 1840, opacity: 0 }, 'power2.in'),
    ]),
    out(glyph.disc, [
      kf(0.74, { x: 1592, y: 470, opacity: 0, scale: 0.55 }, 'none'),
      kf(1.02, { x: 1592, y: 470, opacity: 1, scale: 1.08 }, 'back.out(1.7)'),
      kf(1.16, { x: 1592, y: 470, opacity: 1, scale: 1 }, 'power2.out'),
      kf(2.3, { x: 1592, y: 470, opacity: 1, scale: 1 }, 'none'),
      kf(2.8, { x: 2160, y: 470, opacity: 0, scale: 1 }, 'power2.in'),
    ]),
    out(glyph.glyph, [
      kf(0.82, { x: 1639, y: 507, opacity: 0, scale: 0.6 }, 'none'),
      kf(1.06, { x: 1639, y: 507, opacity: 1, scale: 1.05 }, 'back.out(1.7)'),
      kf(1.18, { x: 1639, y: 507, opacity: 1, scale: 1 }, 'power2.out'),
      kf(2.3, { x: 1639, y: 507, opacity: 1, scale: 1 }, 'none'),
      kf(2.8, { x: 2207, y: 507, opacity: 0, scale: 1 }, 'power2.in'),
    ]),
  ];

  return { elements, animations };
}

/* ------------------------------------------------------------------ */
/* Replay OUT                                                          */
/* ------------------------------------------------------------------ */

function replayOut(theme: Theme): { elements: SceneElement[]; animations: AnimationTrack[] } {
  const c = replayPalette(theme);
  const display = fontOf(theme, 'display');
  const body = fontOf(theme, 'body');

  const base = rect('Replay OUT · coverage base', 0, 0, 1920, 1080, linear(118, [c.field, 0], [c.fieldAlt, 0.52], [c.field, 1]), {
    role: 'background',
    dynamicColor: false,
  });
  const fieldA = rect('Replay OUT · teal field', 1500, 0, 1320, 1080, linear(104, [rgba(c.teal, 0.12), 0], [rgba(c.teal, 0.62), 0.48], [rgba(c.teal, 0.96), 1]), {
    role: 'panel',
    clipPath: FIELD_A_CLIP,
    dynamicColor: false,
  });
  const fieldB = rect('Replay OUT · teal field deep', 300, 0, 900, 1080, linear(102, [rgba(c.teal, 0.12), 0], [rgba(c.teal, 0.58), 1]), {
    role: 'accent',
    clipPath: FIELD_B_CLIP,
    dynamicColor: false,
  });
  const plate = rect('Replay OUT · silver plate', 600, 414, 1180, 246, silverPlate(c), {
    role: 'panel',
    clipPath: PLATE_CLIP,
    dynamicColor: false,
    style: {
      ...panelShadow('rgba(0,0,0,0.55)'),
      strokes: [{ id: 'replay-out-plate-edge', color: rgba('#ffffff', 0.55), width: 1 }],
    },
  });
  const plateEdge = rect('Replay OUT · orange plate edge', 572, 414, 30, 246, solid(c.orange), {
    role: 'accent',
    clipPath: EDGE_CLIP,
    dynamicColor: false,
  });
  const liveDot = circle('Replay OUT · live dot', 700, 466, 22, solid(c.orange), {
    dynamicColor: false,
    style: { glow: { blur: 18, color: rgba(c.orange, 0.8), opacity: 0.9 } },
  });
  const kicker = text('Replay OUT · kicker', 744, 452, 800, 30, 'BACK TO LIVE', {
    family: body,
    size: 16,
    weight: 700,
    color: rgba(c.ink, 0.82),
    letterSpacing: 6,
    dynamicColor: false,
  });
  const title = text('Replay OUT · LIVE title', 690, 496, 860, 140, 'LIVE', {
    family: display,
    size: 116,
    weight: 800,
    italic: true,
    color: c.plateInk,
    letterSpacing: 8,
    dynamicColor: false,
  });
  const subline = text('Replay OUT · subline', 700, 700, 900, 28, 'RETURNING TO THE MATCH CENTRE', {
    family: body,
    size: 14,
    weight: 600,
    color: rgba(c.ink, 0.62),
    letterSpacing: 4,
    dynamicColor: false,
  });
  const sweep = lightSweep('Replay OUT · light sweep', c, 900, 424, 170, 226);

  const elements: SceneElement[] = [
    base,
    fieldA,
    fieldB,
    plateEdge,
    plate,
    edgeBracket('Replay OUT · corner top', 92, 92, 190, rgba(c.teal, 0.9)),
    edgeBracket('Replay OUT · corner bottom', 1638, 798, 190, rgba(c.teal, 0.9), true),
    liveDot,
    kicker,
    title,
    subline,
    sweep,
  ];

  const out = (el: SceneElement, frames: ReturnType<typeof kf>[]) => track(el, `Replay OUT · ${el.name}`, frames);
  const exitX = -2320;
  const animations: AnimationTrack[] = [
    out(base, [
      kf(0, { x: 0, y: 0, opacity: 0, scale: 1.03 }, 'none'),
      kf(0.22, { x: 0, y: 0, opacity: 1, scale: 1 }, 'power2.out'),
      kf(1.5, { x: 0, y: 0, opacity: 1, scale: 1 }, 'none'),
      kf(2.5, { x: exitX, y: 0, opacity: 1, scale: 1 }, 'power3.in'),
    ]),
    out(fieldA, [
      kf(0, { x: 2380, opacity: 0 }, 'none'),
      kf(0.08, { x: 2380, opacity: 1 }, 'none'),
      kf(0.6, { x: 1500, opacity: 1 }, 'power4.out'),
      kf(1.48, { x: 1500, opacity: 1 }, 'none'),
      kf(2.44, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(fieldB, [
      kf(0, { x: 1300, opacity: 0 }, 'none'),
      kf(0.16, { x: 1300, opacity: 1 }, 'none'),
      kf(0.74, { x: 300, opacity: 1 }, 'power4.out'),
      kf(1.5, { x: 300, opacity: 1 }, 'none'),
      kf(2.46, { x: exitX - 160, opacity: 1 }, 'power3.in'),
    ]),
    out(plateEdge, [
      kf(0, { x: -2280, opacity: 0 }, 'none'),
      kf(0.24, { x: -2280, opacity: 1 }, 'none'),
      kf(0.82, { x: 572, opacity: 1 }, 'power4.out'),
      kf(1.38, { x: 572, opacity: 1 }, 'none'),
      kf(2.38, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(plate, [
      kf(0, { x: -2280, opacity: 0 }, 'none'),
      kf(0.2, { x: -2280, opacity: 1 }, 'none'),
      kf(0.78, { x: 600, opacity: 1 }, 'power4.out'),
      kf(1.36, { x: 600, opacity: 1 }, 'none'),
      kf(2.36, { x: exitX, opacity: 1 }, 'power3.in'),
    ]),
    out(liveDot, [
      kf(0.56, { x: 700, y: 466, opacity: 0, scale: 0.4 }, 'none'),
      kf(0.78, { x: 700, y: 466, opacity: 1, scale: 1.1 }, 'back.out(1.7)'),
      kf(0.9, { x: 700, y: 466, opacity: 1, scale: 1 }, 'power2.out'),
      kf(1.32, { x: 700, y: 466, opacity: 1, scale: 1 }, 'none'),
      kf(2.3, { x: -2060, y: 466, opacity: 0, scale: 1 }, 'power2.in'),
    ]),
    out(kicker, [
      kf(0.58, { x: 744, y: 462, opacity: 0 }, 'none'),
      kf(0.84, { x: 744, y: 452, opacity: 1 }, 'power3.out'),
      kf(1.3, { x: 744, y: 452, opacity: 1 }, 'none'),
      kf(2.28, { x: -2040, y: 452, opacity: 0 }, 'power2.in'),
    ]),
    out(title, [
      kf(0.64, { x: 690, y: 536, opacity: 0, scale: 0.92, blur: 10 }, 'none'),
      kf(0.98, { x: 690, y: 496, opacity: 1, scale: 1.02, blur: 0 }, 'power4.out'),
      kf(1.1, { x: 690, y: 496, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
      kf(1.3, { x: 690, y: 496, opacity: 1, scale: 1 }, 'none'),
      kf(2.28, { x: -2080, y: 496, opacity: 0, scale: 1 }, 'power2.in'),
    ]),
    out(subline, [
      kf(0.76, { x: 700, y: 716, opacity: 0 }, 'none'),
      kf(1.02, { x: 700, y: 700, opacity: 1 }, 'power3.out'),
      kf(1.28, { x: 700, y: 700, opacity: 1 }, 'none'),
      kf(2.26, { x: -2000, y: 700, opacity: 0 }, 'power2.in'),
    ]),
    out(sweep, [
      kf(0.74, { x: 900, opacity: 0 }, 'none'),
      kf(0.86, { x: 980, opacity: 0.9 }, 'power2.out'),
      kf(1.4, { x: 180, opacity: 0 }, 'power2.in'),
    ]),
  ];

  return { elements, animations };
}

/* ------------------------------------------------------------------ */
/* Replay overlay                                                      */
/* ------------------------------------------------------------------ */

function replayOverlay(theme: Theme): { elements: SceneElement[]; animations: AnimationTrack[] } {
  const c = replayPalette(theme);
  const display = fontOf(theme, 'display');
  const body = fontOf(theme, 'body');

  const bar = rect('Replay overlay · label bar', 92, 792, 892, 154, linear(96, [rgba(c.field, 0.97), 0], [rgba(c.fieldAlt, 0.95), 1]), {
    role: 'panel',
    clipPath: 'polygon(0 0, 97.2% 0, 100% 100%, 0 100%)',
    dynamicColor: false,
    style: {
      ...panelShadow('rgba(0,0,0,0.6)'),
      strokes: [{ id: 'replay-overlay-edge', color: rgba(c.teal, 0.55), width: 1 }],
    },
  });
  const barEdge = rect('Replay overlay · teal edge', 92, 792, 10, 154, solid(c.teal), {
    role: 'accent',
    dynamicColor: false,
  });
  const disc = circle('Replay overlay · play disc', 132, 832, 74, solid(c.orange), {
    dynamicColor: false,
    loop: { kind: 'pulse', duration: 2.2 },
    style: {
      shadow: { x: 0, y: 10, blur: 28, spread: -6, color: rgba(c.orange, 0.5) },
      strokes: [{ id: 'overlay-disc-ring', color: rgba('#ffffff', 0.35), width: 2 }],
    },
  });
  const glyph = triangle('Replay overlay · play glyph', 161, 852, 22, 34, solid(c.plateInk), {
    rotation: 90,
    dynamicColor: false,
  });
  const label = text('Replay overlay · REPLAY', 236, 816, 360, 54, 'REPLAY', {
    family: display,
    size: 44,
    weight: 800,
    italic: true,
    color: c.ink,
    letterSpacing: 3,
    dynamicColor: false,
  });
  const speed = text('Replay overlay · speed', 238, 872, 420, 26, 'SLOW MOTION  ·  0.5×', {
    family: body,
    size: 14,
    weight: 600,
    color: c.teal,
    letterSpacing: 3,
    dynamicColor: false,
  });
  const progressTrack = rect('Replay overlay · progress track', 238, 912, 690, 4, solid(rgba(c.ink, 0.18)), {
    dynamicColor: false,
  });
  const progressFill = rect('Replay overlay · progress fill', 238, 912, 404, 4, solid(c.teal), {
    role: 'line',
    dynamicColor: false,
  });
  const progressDot = circle('Replay overlay · progress dot', 630, 904, 20, solid(c.orange), {
    dynamicColor: false,
    style: { strokes: [{ id: 'overlay-dot-edge', color: rgba(c.field, 0.9), width: 3 }] },
  });
  const timecode = text('Replay overlay · timecode', 238, 924, 300, 20, '14.4  ·  MATCH REPLAY', {
    family: body,
    size: 11,
    weight: 600,
    color: rgba(c.ink, 0.52),
    letterSpacing: 2,
    dynamicColor: false,
  });
  const camera = rect('Replay overlay · camera chip', 620, 818, 330, 44, solid(rgba(c.fieldAlt, 0.92)), {
    dynamicColor: false,
    style: {
      radii: [4, 4, 4, 4],
      strokes: [{ id: 'camera-chip-edge', color: rgba(c.teal, 0.4), width: 1 }],
    },
  });
  const cameraText = text('Replay overlay · camera angle', 640, 828, 300, 24, 'CAM 05  ·  BEHIND THE STUMPS', {
    family: body,
    size: 13,
    weight: 600,
    color: rgba(c.ink, 0.82),
    letterSpacing: 2,
    dynamicColor: false,
  });
  const info = rect('Replay overlay · event plate', 1010, 792, 640, 154, linear(96, [rgba(c.field, 0.2), 0], [rgba(c.fieldAlt, 0.94), 0.32], [rgba(c.field, 0.94), 1]), {
    role: 'panel',
    clipPath: 'polygon(2.8% 0, 100% 0, 100% 100%, 0 100%)',
    dynamicColor: false,
    style: {
      ...panelShadow('rgba(0,0,0,0.55)'),
      strokes: [{ id: 'replay-info-edge', color: rgba(c.ink, 0.12), width: 1 }],
    },
  });
  const infoKicker = text('Replay overlay · event kicker', 1048, 810, 580, 22, 'REPLAY  ·  {event.title}', {
    family: body,
    size: 12,
    weight: 700,
    color: c.orange,
    letterSpacing: 3,
    dynamicColor: false,
  });
  const player = text('Replay overlay · player', 1046, 836, 580, 54, '{event.player}', {
    family: display,
    size: 38,
    weight: 700,
    color: c.ink,
    letterSpacing: 1,
    bind: 'event.player',
  });
  const detail = text('Replay overlay · event detail', 1048, 892, 580, 26, '{event.subtitle}  ·  {event.detail}', {
    family: body,
    size: 15,
    weight: 500,
    color: rgba(c.ink, 0.66),
    letterSpacing: 1,
  });
  const crest = image('Replay overlay · team crest', 1710, 88, 120, 120, '{batting.logo}', {
    opacity: 0.94,
  });
  const tournament = text('Replay overlay · tournament', 1370, 86, 320, 26, '{match.tournament}', {
    family: body,
    size: 13,
    weight: 600,
    color: rgba(c.ink, 0.7),
    letterSpacing: 3,
    align: 'right',
  });
  const sponsor = text('Replay overlay · sponsor', 1370, 1004, 450, 22, 'BROADCAST PARTNER', {
    family: body,
    size: 10,
    weight: 600,
    color: rgba(c.ink, 0.35),
    letterSpacing: 4,
    align: 'right',
    dynamicColor: false,
  });

  const elements: SceneElement[] = [
    barEdge,
    bar,
    info,
    crest,
    tournament,
    disc,
    glyph,
    label,
    speed,
    camera,
    cameraText,
    progressTrack,
    progressFill,
    progressDot,
    timecode,
    infoKicker,
    player,
    detail,
    sponsor,
  ];

  const out = (el: SceneElement, frames: ReturnType<typeof kf>[]) => track(el, `Replay overlay · ${el.name}`, frames);

  const slide = (el: SceneElement, delay: number, dx: number, dy = 0): AnimationTrack =>
    out(el, [
      kf(delay, { x: el.x + dx, y: el.y + dy, opacity: 0 }, 'none'),
      kf(delay + 0.42, { x: el.x, y: el.y, opacity: el.opacity }, 'power4.out'),
    ]);

  const animations: AnimationTrack[] = [
    slide(bar, 0, -180),
    slide(barEdge, 0.04, -180),
    slide(info, 0.16, 160),
    slide(crest, 0.34, 0, 22),
    slide(tournament, 0.4, 0, 18),
    slide(disc, 0.22, 0, 0),
    slide(glyph, 0.26, 0, 0),
    slide(label, 0.28, -90),
    slide(speed, 0.34, -90),
    slide(camera, 0.42, 0, 24),
    slide(cameraText, 0.46, 0, 24),
    slide(progressTrack, 0.5, 0, 12),
    slide(progressFill, 0.52, 0, 12),
    slide(progressDot, 0.52, 0, 12),
    slide(timecode, 0.56, 0, 12),
    slide(infoKicker, 0.5, 70),
    slide(player, 0.54, 70),
    slide(detail, 0.6, 70),
    slide(sponsor, 0.66, 0, 16),
  ];

  return { elements, animations };
}

/* ------------------------------------------------------------------ */
/* Assembly                                                            */
/* ------------------------------------------------------------------ */

export type ReplayGraphicKey = 'replay-in' | 'replay-overlay' | 'replay-out';

export interface ReplayBuild {
  elements: SceneElement[];
  animations: AnimationTrack[];
  duration: number;
  behavior: 'one-shot' | 'persistent';
  coverage?: Graphic['coverage'];
}

export const REPLAY_TIMINGS = {
  'replay-in': { duration: 3.2, coverage: { start: 0.95, end: 2.45, switchAt: 1.4, source: 'replay' as const } },
  'replay-overlay': { duration: 6, coverage: undefined },
  'replay-out': { duration: 2.6, coverage: { start: 0.3, end: 1.55, switchAt: 0.8, source: 'live' as const } },
};

export function isReplayGraphic(key: string): key is ReplayGraphicKey {
  return key === 'replay-in' || key === 'replay-overlay' || key === 'replay-out';
}

export function buildReplayGraphic(theme: Theme, key: ReplayGraphicKey): Graphic {
  const built =
    key === 'replay-in' ? replayIn(theme) : key === 'replay-overlay' ? replayOverlay(theme) : replayOut(theme);
  const timing = REPLAY_TIMINGS[key];
  return {
    id: `graphic-${theme.id}-${key}`,
    key,
    name: GRAPHIC_LABELS[key],
    category: key === 'replay-overlay' ? 'Replay' : 'Broadcast transitions',
    width: 1920,
    height: 1080,
    background: null,
    elements: built.elements,
    animations: built.animations,
    duration: timing.duration,
    fps: 60,
    preset: 'replay-stinger',
    description:
      key === 'replay-in'
        ? 'Full-screen replay stinger. Covers the program feed at the configured switch point, then reveals the replay source.'
        : key === 'replay-out'
          ? 'Return-to-live stinger. Covers the replay, switches back to the live camera, then clears.'
          : 'Transparent replay lower third: label, playback speed, camera angle, event and player information.',
    behavior: key === 'replay-overlay' ? 'persistent' : 'one-shot',
    group: key === 'replay-overlay' ? 'REPLAY' : 'TRANSITION',
    coverage: timing.coverage,
  };
}

/** Plain data version used by the standalone package renderer / docs. */
export function replayStoryboard(key: ReplayGraphicKey): Array<{ at: number; label: string }> {
  if (key === 'replay-in')
    return [
      { at: 0, label: 'Teal panels enter from frame edge' },
      { at: 0.55, label: 'Silver plate slides in' },
      { at: 0.95, label: 'Full coverage reached · cut to replay' },
      { at: 1.05, label: 'REPLAY typography + orange icon settle' },
      { at: 1.05, label: 'Light sweep crosses the plate' },
      { at: 2.45, label: 'Coverage clears, replay reveals' },
    ];
  if (key === 'replay-out')
    return [
      { at: 0, label: 'Return panels enter from right' },
      { at: 0.3, label: 'Full coverage reached · cut to live' },
      { at: 0.8, label: 'LIVE typography settles' },
      { at: 1.55, label: 'Coverage clears, live camera reveals' },
    ];
  return [
    { at: 0, label: 'Replay label slides in' },
    { at: 0.42, label: 'Event and player information joins' },
    { at: 0.66, label: 'Sponsor line and metadata settle' },
    { at: 6, label: 'Holds until the replay controller clears it' },
  ];
}
