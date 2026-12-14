import type {
  AnimationTrack,
  ElementStyle,
  Graphic,
  GraphicKey,
  SceneElement,
  Theme,
} from './types';
import { GRAPHIC_LABELS } from './types';
import { GRAPHIC_GROUP } from './broadcast';
import { buildReplayGraphic, isReplayGraphic } from './replay';
import {
  beginGraphic,
  circle,
  ellipse,
  entrance,
  exitTrack,
  fontOf,
  image,
  kf,
  line,
  linear,
  path,
  radial,
  rect,
  rgba,
  solid,
  text,
  track,
  triangle,
  uid,
} from './scene';

interface Ctx {
  theme: Theme;
  p: Theme['palette'];
  key: GraphicKey;
  display: string;
  body: string;
  numeric: string;
}

const styleBase = (ctx: Ctx): ElementStyle => ({
  fontFamily: ctx.body,
  color: ctx.p.ink,
});

function panelShadow(): ElementStyle {
  return { shadow: { x: 0, y: 18, blur: 50, spread: -10, color: 'rgba(0,0,0,0.65)' } };
}

function borderStyle(color: string, width = 1, opacity = 1): ElementStyle {
  return { strokes: [{ id: `stroke-${color}-${width}`, color, width, opacity }] };
}

function micro(
  ctx: Ctx,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  content: string,
  color: string,
  size = 15,
  opts: Parameters<typeof text>[6] = {},
): SceneElement {
  return text(name, x, y, w, h, content, {
    family: ctx.body,
    size,
    weight: 600,
    letterSpacing: 2.4,
    color,
    uppercase: true,
    ...opts,
  });
}

function statTriplet(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  gap: number,
  items: Array<{ label: string; value: string; bind?: string; color?: string }>,
  align: 'left' | 'center' | 'right' = 'left',
  valueSize = 34,
): SceneElement[] {
  return items.flatMap((item, i) => [
    text(`Stat value ${item.label}`, x + i * (w + gap), y, w, valueSize + 6, item.value, {
      family: ctx.numeric,
      size: valueSize,
      weight: 700,
      color: item.color ?? ctx.p.ink,
      align,
      bind: item.bind,
    }),
    micro(ctx, `Stat label ${item.label}`, x + i * (w + gap), y + valueSize + 4, w, 20, item.label, ctx.p.muted, 12, { align }),
  ]);
}

function ornateCorner(ctx: Ctx, x: number, y: number, flipX = false, flipY = false, color?: string): SceneElement {
  const c = color ?? ctx.p.accent;
  return path(
    'Corner ornament',
    x,
    y,
    64,
    64,
    'M2 62V2h60 M12 62V12h50',
    {
      rotation: (flipX ? 90 : 0) + (flipY ? 180 : 0),
      style: {
        fill: { type: 'solid', color: 'transparent' },
        strokes: [{ id: 'orn', color: c, width: 2, opacity: 0.75 }],
      },
    },
  );
}

/* ------------------------------------------------------------------ */
/* SCOREBOARD                                                          */
/* ------------------------------------------------------------------ */

function scoreboardNeon(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const accent = p.accent;
  return [
    rect('Scoreboard panel', 80, 742, 1290, 282, linear(180, [rgba('#061019', 0.96), 0], [rgba('#04161f', 0.94), 1]), {
      role: 'panel',
      clipPath: 'polygon(0 0, 100% 0, 97.4% 100%, 0 100%)',
      style: {
        ...panelShadow(),
        strokes: [{ id: 'panel-edge', color: rgba(accent, 0.55), width: 1 }],
      },
    }),
    rect('Top accent rail', 80, 742, 1180, 4, solid(accent), { role: 'accent' }),
    rect('Orange shard', 1266, 742, 104, 282, linear(115, [p.accent2, 0], [rgba('#a82f00', 0.9), 1]), {
      role: 'accent',
      clipPath: 'polygon(38% 0, 100% 0, 62% 100%, 0 100%)',
    }),
    rect('Home colour strip', 128, 792, 7, 160, solid('{home.color}'), { role: 'team' }),
    rect('Away colour strip', 616, 792, 7, 160, solid('{away.color}'), { role: 'team' }),
    image('Home crest', 148, 806, 124, 124, '{home.logo}', { role: 'team' }),
    image('Away crest', 636, 806, 124, 124, '{away.logo}', { role: 'team' }),
    text('Home short name', 292, 786, 280, 44, '{home.short}', {
      family: ctx.display, size: 38, weight: 700, color: p.ink, bind: 'home.short', letterSpacing: 1.5,
    }),
    text('Home score', 290, 824, 290, 92, '{home.score}', {
      family: ctx.numeric, size: 88, weight: 700, color: p.ink, bind: 'home.score', letterSpacing: -2,
    }),
    text('Home overs', 294, 918, 220, 28, 'OVERS {home.overs}', { family: ctx.body, size: 17, weight: 600, color: p.muted, letterSpacing: 1.2 }),
    text('Home run rate', 500, 918, 150, 28, 'RR {home.rr}', { family: ctx.body, size: 17, weight: 600, color: p.muted, letterSpacing: 1.2 }),
    text('Away short name', 780, 786, 280, 44, '{away.short}', {
      family: ctx.display, size: 38, weight: 700, color: p.ink, bind: 'away.short', letterSpacing: 1.5,
    }),
    text('Away score', 778, 824, 290, 92, '{away.score}', {
      family: ctx.numeric, size: 88, weight: 700, color: p.ink, bind: 'away.score', letterSpacing: -2,
    }),
    text('Away overs', 782, 918, 220, 28, 'OVERS {away.overs}', { family: ctx.body, size: 17, weight: 600, color: p.muted, letterSpacing: 1.2 }),
    text('Away run rate', 988, 918, 150, 28, 'RR {away.rr}', { family: ctx.body, size: 17, weight: 600, color: p.muted, letterSpacing: 1.2 }),
    text('Batting pill', 486, 794, 74, 24, 'BAT', {
      family: ctx.body, size: 11, weight: 700, color: '#041017', align: 'center', letterSpacing: 2,
      style: { fill: solid(accent), radii: [3, 3, 3, 3] },
    }),
    micro(ctx, 'Tournament kicker', 128, 758, 600, 26, 'GLOBAL T20 SERIES · MATCH 24 · LIVE', accent, 13),
    text('Innings label', 1100, 762, 180, 24, '{match.inningsLabel}', {
      family: ctx.body, size: 12, weight: 600, color: p.muted, align: 'right', letterSpacing: 1.6,
    }),
    rect('Equation divider', 1092, 792, 1, 160, solid(rgba(accent, 0.24))),
    micro(ctx, 'Equation label', 1110, 800, 220, 22, 'CHASE', p.accent2, 12),
    text('Required runs', 1110, 824, 220, 64, '{match.required}', {
      family: ctx.numeric, size: 60, weight: 700, color: p.ink, bind: 'match.required',
    }),
    micro(ctx, 'Balls remaining label', 1110, 892, 220, 20, 'RUNS FROM', p.muted, 11),
    text('Balls remaining', 1110, 908, 220, 48, '{match.ballsRemaining} BALLS', {
      family: ctx.numeric, size: 28, weight: 600, color: accent, letterSpacing: 0.5,
    }),
    rect('Stats rail', 128, 956, 990, 1, solid(rgba(p.ink, 0.12)), { role: 'line' }),
    micro(ctx, 'Powerplay stat', 128, 970, 180, 18, 'POWERPLAY {match.powerplay}', p.muted, 12),
    micro(ctx, 'Partnership stat', 330, 970, 220, 18, 'PARTNERSHIP {partnership.runs} ({partnership.balls})', p.muted, 12),
    micro(ctx, 'Target stat', 590, 970, 160, 18, 'TARGET {match.target}', p.muted, 12),
    micro(ctx, 'Rate stat', 790, 970, 220, 18, 'REQ RATE {match.rrr}', accent, 12),
    micro(ctx, 'Format stat', 1010, 970, 120, 18, '{match.format}', p.muted, 12),
    text('Scoreboard equation', 80, 1000, 1290, 20, '{match.equation}', {
      family: ctx.body, size: 16, weight: 600, color: rgba(p.ink, 0.82), letterSpacing: 1.6, align: 'center',
    }),
  ];
}

function scoreboardRoyal(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Scoreboard panel', 246, 760, 1428, 250, linear(180, [rgba('#080d24', 0.97), 0], [rgba('#0b1230', 0.97), 1]), {
      role: 'panel',
      style: {
        ...panelShadow(),
        strokes: [
          { id: 'gold-top', color: p.accent, width: 2, opacity: 0.9 },
          { id: 'gold-inner', color: rgba(p.accent, 0.32), width: 1, inset: true },
        ],
      },
    }),
    rect('Gold rule top', 266, 774, 1388, 1, solid(rgba(p.accent, 0.55)), { role: 'line' }),
    rect('Gold rule bottom', 266, 996, 1388, 1, solid(rgba(p.accent, 0.55)), { role: 'line' }),
    ornateCorner(ctx, 264, 778),
    ornateCorner(ctx, 1656, 778, true),
    ornateCorner(ctx, 264, 966, false, true),
    ornateCorner(ctx, 1656, 966, true, true),
    image('Home crest', 320, 800, 128, 128, '{home.logo}', { role: 'team' }),
    image('Away crest', 1600, 800, 128, 128, '{away.logo}', { role: 'team' }),
    text('Home short name', 480, 790, 360, 40, '{home.short}', {
      family: ctx.display, size: 32, weight: 600, color: p.accent, bind: 'home.short', letterSpacing: 4,
    }),
    text('Home score', 478, 822, 360, 92, '{home.score}', {
      family: ctx.numeric, size: 78, weight: 600, color: p.ink, bind: 'home.score', letterSpacing: -1,
    }),
    text('Home overs', 480, 916, 220, 26, 'OVERS {home.overs}  ·  RR {home.rr}', {
      family: ctx.body, size: 16, weight: 500, color: p.muted, letterSpacing: 1.4,
    }),
    text('Away short name', 1098, 790, 360, 40, '{away.short}', {
      family: ctx.display, size: 32, weight: 600, color: p.accent, bind: 'away.short', letterSpacing: 4, align: 'right',
    }),
    text('Away score', 1098, 822, 360, 92, '{away.score}', {
      family: ctx.numeric, size: 78, weight: 600, color: p.ink, bind: 'away.score', letterSpacing: -1, align: 'right',
    }),
    text('Away overs', 1098, 916, 360, 26, 'OVERS {away.overs}  ·  RR {away.rr}', {
      family: ctx.body, size: 16, weight: 500, color: p.muted, letterSpacing: 1.4, align: 'right',
    }),
    rect('Centre diamond', 944, 838, 32, 32, solid(p.accent), {
      rotation: 45,
      style: { strokes: [{ id: 'dia', color: rgba('#000000', 0.4), width: 1 }] },
    }),
    text('VS', 908, 884, 104, 30, 'VS', {
      family: ctx.display, size: 20, weight: 600, color: p.muted, align: 'center', letterSpacing: 6,
    }),
    micro(ctx, 'Tournament kicker', 720, 728, 480, 26, 'PREMIER CUP 2026 · MATCH 24', p.accent, 12, { align: 'center' }),
    micro(ctx, 'Live label', 720, 1008, 480, 24, 'LIVE · 2ND INNINGS', rgba(p.ink, 0.7), 11, { align: 'center' }),
    text('Royal equation', 560, 964, 800, 28, '{match.equation}', {
      family: ctx.body, size: 20, weight: 500, color: p.ink, align: 'center', letterSpacing: 1.2,
    }),
    text('Royal stats', 500, 1020, 920, 24, 'TARGET {match.target}  ·  PARTNERSHIP {partnership.runs} ({partnership.balls})  ·  REQ RATE {match.rrr}', {
      family: ctx.body, size: 15, weight: 500, color: p.muted, align: 'center', letterSpacing: 1.2,
    }),
  ];
}

function scoreboardStadium(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Scoreboard band', 0, 756, 1920, 284, solid(rgba('#08080a', 0.97)), { role: 'panel' }),
    rect('Red top rule', 0, 752, 1920, 8, solid(p.accent), { role: 'accent' }),
    rect('Home slab', 0, 760, 742, 280, linear(105, [rgba('#17171b', 0.98), 0], [rgba('#09090b', 0.99), 1]), {
      role: 'team',
      clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0 100%)',
    }),
    rect('Away slab', 1178, 760, 742, 280, linear(75, [rgba('#09090b', 0.99), 0], [rgba('#17171b', 0.98), 1]), {
      role: 'team',
      clipPath: 'polygon(8% 0, 100% 0, 100% 100%, 0 100%)',
    }),
    rect('Home team colour', 0, 760, 14, 280, solid('{home.color}'), { role: 'team' }),
    rect('Away team colour', 1906, 760, 14, 280, solid('{away.color}'), { role: 'team' }),
    rect('Home hazard stripe 1', 640, 760, 26, 280, solid(rgba(p.accent, 0.4)), { rotation: 18 }),
    rect('Home hazard stripe 2', 690, 760, 10, 280, solid(rgba(p.accent, 0.2)), { rotation: 18 }),
    image('Home crest', 72, 792, 150, 150, '{home.logo}', { role: 'team' }),
    image('Away crest', 1698, 792, 150, 150, '{away.logo}', { role: 'team' }),
    text('Home short name', 246, 780, 380, 62, '{home.short}', {
      family: ctx.display, size: 58, weight: 400, color: p.ink, bind: 'home.short', letterSpacing: 1,
    }),
    text('Home score', 242, 842, 420, 146, '{home.score}', {
      family: ctx.numeric, size: 132, weight: 400, color: p.ink, bind: 'home.score', letterSpacing: -3,
    }),
    text('Home overs', 250, 976, 340, 34, 'OVERS {home.overs}  ·  RR {home.rr}', {
      family: ctx.body, size: 19, weight: 600, color: p.muted, letterSpacing: 1.6,
    }),
    text('Away short name', 1294, 780, 380, 62, '{away.short}', {
      family: ctx.display, size: 58, weight: 400, color: p.ink, bind: 'away.short', letterSpacing: 1, align: 'right',
    }),
    text('Away score', 1294, 842, 420, 146, '{away.score}', {
      family: ctx.numeric, size: 132, weight: 400, color: p.ink, bind: 'away.score', letterSpacing: -3, align: 'right',
    }),
    text('Away overs', 1330, 976, 340, 34, 'OVERS {away.overs}  ·  RR {away.rr}', {
      family: ctx.body, size: 19, weight: 600, color: p.muted, letterSpacing: 1.6, align: 'right',
    }),
    rect('Centre block', 792, 760, 336, 280, solid(rgba('#101013', 0.98)), { role: 'accent' }),
    triangle('Centre notch', 760, 896, 32, 40, solid(p.accent), { rotation: 90 }),
    triangle('Centre notch right', 1128, 896, 32, 40, solid(p.accent), { rotation: -90 }),
    micro(ctx, 'Format badge', 812, 780, 296, 22, '{match.format}', p.accent, 11, { align: 'center' }),
    text('Stadium equation', 806, 816, 308, 96, '{match.equation}', {
      family: ctx.display, size: 34, weight: 400, color: p.ink, align: 'center', lineHeight: 1,
    }),
    text('Stadium required', 806, 920, 308, 60, '{match.required}', {
      family: ctx.numeric, size: 54, weight: 400, color: p.accent, align: 'center',
    }),
    micro(ctx, 'Runs from balls', 806, 976, 308, 20, 'RUNS FROM {match.ballsRemaining} BALLS', p.muted, 11, { align: 'center' }),
    rect('Stadium ticker', 0, 1040, 1920, 40, solid(p.accent2), { role: 'footer' }),
    text('Stadium ticker text', 40, 1048, 1840, 24, 'TARGET {match.target}   ·   PARTNERSHIP {partnership.runs} ({partnership.balls})   ·   REQUIRED RATE {match.rrr}   ·   POWERPLAY {match.powerplay}', {
      family: ctx.body, size: 14, weight: 700, color: '#0a0a0c', letterSpacing: 2.4, align: 'center',
    }),
    micro(ctx, 'Stadium kicker', 0, 718, 1920, 24, 'EDGE LEAGUE · 2ND INNINGS · LIVE', p.muted, 12, { align: 'center' }),
  ];
}

function scoreboardArena(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Scoreboard capsule', 270, 750, 1380, 290, linear(135, [rgba('#1a0c33', 0.95), 0], [rgba('#0b0618', 0.97), 0.55], [rgba('#170b2c', 0.95), 1]), {
      role: 'panel',
      style: {
        ...panelShadow(),
        radii: [36, 36, 36, 36],
        strokes: [{ id: 'arena-edge', color: rgba(p.accent, 0.55), width: 1.5 }],
        glow: { blur: 36, color: rgba(p.accent, 0.35) },
      },
    }),
    ellipse('Orbit ring large', 120, 610, 1680, 520, solid('transparent'), {
      style: { strokes: [{ id: 'orbit', color: rgba(p.accent2, 0.16), width: 2 }] },
    }),
    ellipse('Orbit ring small', 340, 690, 1240, 420, solid('transparent'), {
      style: { strokes: [{ id: 'orbit2', color: rgba(p.accent, 0.2), width: 1 }] },
    }),
    rect('Top gradient line', 380, 750, 1160, 3, linear(90, [rgba(p.accent, 0), 0], [p.accent2, 0.5], [rgba(p.accent, 0), 1])),
    image('Home crest', 330, 790, 136, 136, '{home.logo}', { role: 'team' }),
    image('Away crest', 1452, 790, 136, 136, '{away.logo}', { role: 'team' }),
    ellipse('Home crest ring', 318, 778, 160, 160, solid('transparent'), {
      style: { strokes: [{ id: 'ring', color: rgba(p.accent2, 0.55), width: 1.5 }] },
    }),
    ellipse('Away crest ring', 1440, 778, 160, 160, solid('transparent'), {
      style: { strokes: [{ id: 'ring2', color: rgba(p.accent, 0.55), width: 1.5 }] },
    }),
    text('Home short name', 494, 788, 260, 38, '{home.short}', {
      family: ctx.display, size: 32, weight: 500, color: p.ink, bind: 'home.short', letterSpacing: 2,
    }),
    text('Home score', 492, 822, 280, 86, '{home.score}', {
      family: ctx.numeric, size: 76, weight: 600, color: p.ink, bind: 'home.score', letterSpacing: -1,
    }),
    text('Home overs', 496, 906, 220, 26, 'OVERS {home.overs}  ·  RR {home.rr}', {
      family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1,
    }),
    text('Away short name', 1292, 788, 250, 38, '{away.short}', {
      family: ctx.display, size: 32, weight: 500, color: p.ink, bind: 'away.short', letterSpacing: 2, align: 'right',
    }),
    text('Away score', 1208, 822, 280, 86, '{away.score}', {
      family: ctx.numeric, size: 76, weight: 600, color: p.ink, bind: 'away.score', letterSpacing: -1, align: 'right',
    }),
    text('Away overs', 1208, 906, 280, 26, 'OVERS {away.overs}  ·  RR {away.rr}', {
      family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1, align: 'right',
    }),
    rect('Equation capsule', 820, 808, 610, 118, linear(90, [rgba(p.accent, 0.2), 0], [rgba(p.accent2, 0.12), 1]), {
      role: 'accent', style: { radii: [59, 59, 59, 59], strokes: [{ id: 'eq', color: rgba(p.accent2, 0.5), width: 1 }] },
    }),
    micro(ctx, 'Equation kicker', 852, 822, 546, 20, 'CHASE EQUATION', p.accent2, 11, { align: 'center' }),
    text('Arena equation', 842, 842, 566, 42, 'NEED {match.required} FROM {match.ballsRemaining}', {
      family: ctx.display, size: 28, weight: 500, color: p.ink, align: 'center', letterSpacing: 1,
    }),
    text('Arena required rate', 842, 884, 566, 26, 'REQUIRED RATE {match.rrr}  ·  TARGET {match.target}', {
      family: ctx.body, size: 13, weight: 500, color: p.muted, align: 'center', letterSpacing: 1.4,
    }),
    micro(ctx, 'Tournament kicker', 300, 766, 1320, 22, 'ARENA CHAMPIONSHIP · MATCH 24', rgba(p.ink, 0.7), 11, { align: 'center' }),
    text('Arena stats', 360, 962, 1200, 26, 'PARTNERSHIP {partnership.runs} ({partnership.balls})     ·     POWERPLAY {match.powerplay}     ·     {match.inningsLabel}', {
      family: ctx.body, size: 14, weight: 500, color: p.muted, align: 'center', letterSpacing: 1.6,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* REPLAY                                                              */
/* ------------------------------------------------------------------ */

function replayGraphic(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Replay backdrop', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.97), 0], [rgba(p.bgAlt, 0.98), 0.55], [rgba(p.bg, 0.98), 1]), { role: 'panel' }),
    rect('Replay colour field', 0, 0, 560, 1080, linear(100, [rgba('{batting.color}', 0.42), 0], [rgba(p.bg, 0.2), 1]), {
      role: 'accent',
      clipPath: 'polygon(0 0, 100% 0, 64% 100%, 0 100%)',
    }),
    rect('Replay top rule', 0, 0, 1920, 6, solid(p.accent), { role: 'accent' }),
    rect('Replay bottom rule', 0, 966, 1920, 2, solid(rgba(p.accent, 0.55)), { role: 'line' }),
    text('Replay kicker', 120, 122, 900, 32, 'MATCH REPLAY · {match.tournament}', {
      family: ctx.body, size: 15, weight: 700, color: p.accent, letterSpacing: 4, role: 'kicker',
    }),
    text('Replay title', 100, 178, 1260, 300, 'REPLAY', {
      family: ctx.display, size: 238, weight: 700, color: p.ink, letterSpacing: 2, role: 'title',
    }),
    text('Replay play label', 120, 500, 700, 32, 'WATCH THE MOMENT AGAIN', {
      family: ctx.body, size: 13, weight: 600, color: p.muted, letterSpacing: 3,
    }),
    rect('Replay play disc', 720, 474, 74, 74, solid(p.accent), {
      style: { radii: [37, 37, 37, 37], shadow: { x: 0, y: 10, blur: 30, spread: -6, color: rgba(p.accent, 0.45) } },
    }),
    triangle('Replay play triangle', 748, 496, 28, 30, solid(p.bg), { rotation: 90 }),
    text('Replay player', 120, 610, 1050, 90, '{event.player}', {
      family: ctx.display, size: 62, weight: 600, color: p.ink, letterSpacing: 1, bind: 'event.player',
    }),
    text('Replay event detail', 120, 708, 1000, 34, '{event.subtitle}  ·  {event.detail}', {
      family: ctx.body, size: 18, weight: 500, color: p.muted, letterSpacing: 1.4,
    }),
    rect('Replay progress track', 120, 794, 860, 4, solid(rgba(p.ink, 0.18))),
    rect('Replay progress fill', 120, 794, 540, 4, solid(p.accent2), { role: 'line' }),
    circle('Replay progress dot', 650, 786, 20, solid(p.accent2), { style: { strokes: [{ id: 'dot-edge', color: rgba(p.bg, 0.8), width: 3 }] } }),
    text('Replay progress time', 120, 818, 300, 24, '14.4  ·  MATCH REPLAY', {
      family: ctx.body, size: 11, weight: 600, color: p.muted, letterSpacing: 2,
    }),
    image('Replay team crest', 1530, 120, 240, 240, '{batting.logo}'),
    rect('Replay info plate', 1210, 570, 600, 220, linear(120, [rgba(p.accent, 0.1), 0], [rgba(p.bgAlt, 0.5), 1]), {
      style: { radii: [8, 8, 8, 8], strokes: [{ id: 'replay-info', color: rgba(p.ink, 0.15), width: 1 }] },
    }),
    micro(ctx, 'Replay info label', 1240, 594, 500, 20, 'FROM THE MATCH CENTRE', p.accent, 11),
    text('Replay info headline', 1238, 626, 530, 74, '{home.short} vs {away.short}', {
      family: ctx.display, size: 38, weight: 600, color: p.ink, letterSpacing: 1,
    }),
    text('Replay info score', 1238, 700, 530, 28, '{home.score} ({home.overs})  ·  {away.score} ({away.overs})', {
      family: ctx.body, size: 14, weight: 500, color: p.muted, letterSpacing: 1,
    }),
    text('Replay footer', 120, 1004, 1680, 28, '{match.venue}  ·  {match.format}  ·  LIVE', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.45), letterSpacing: 3,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* COMPACT SCOREBOARD                                                  */
/* ------------------------------------------------------------------ */

function compactScoreboard(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const angular = ctx.theme.archetype === 'neon' || ctx.theme.archetype === 'stadium';
  return [
    rect('Compact bar', 80, 72, 820, 96, linear(90, [rgba(p.bg, 0.97), 0], [rgba(p.bgAlt, 0.97), 1]), {
      role: 'panel',
      clipPath: angular ? 'polygon(0 0, 100% 0, 98% 100%, 0 100%)' : undefined,
      style: {
        ...panelShadow(),
        radii: angular ? [4, 4, 4, 4] : [12, 12, 12, 12],
        strokes: [{ id: 'compact-edge', color: rgba(p.accent, 0.6), width: 1 }],
      },
    }),
    rect('Compact accent', 80, 72, 6, 96, solid(p.accent), { role: 'accent' }),
    image('Compact home crest', 104, 90, 60, 60, '{home.logo}'),
    text('Compact home', 178, 82, 220, 30, '{home.short}', {
      family: ctx.display, size: 22, weight: 600, color: p.ink, letterSpacing: 1.4,
    }),
    text('Compact home score', 178, 106, 200, 42, '{home.score}', {
      family: ctx.numeric, size: 34, weight: 700, color: p.ink, letterSpacing: -0.5,
    }),
    text('Compact home overs', 338, 112, 120, 26, '({home.overs})', { family: ctx.body, size: 14, color: p.muted }),
    rect('Compact divider', 470, 88, 1, 64, solid(rgba(p.ink, 0.16))),
    image('Compact away crest', 492, 90, 60, 60, '{away.logo}'),
    text('Compact away', 566, 82, 220, 30, '{away.short}', {
      family: ctx.display, size: 22, weight: 600, color: p.ink, letterSpacing: 1.4,
    }),
    text('Compact away score', 566, 106, 200, 42, '{away.score}', {
      family: ctx.numeric, size: 34, weight: 700, color: p.ink, letterSpacing: -0.5,
    }),
    text('Compact away overs', 726, 112, 120, 26, '({away.overs})', { family: ctx.body, size: 14, color: p.muted }),
    text('Compact equation', 80, 172, 820, 26, '{match.equation}  ·  RRR {match.rrr}', {
      family: ctx.body, size: 13, weight: 600, color: p.accent, letterSpacing: 1.2,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* BATTING / BOWLING SUMMARY                                           */
/* ------------------------------------------------------------------ */

function summaryPanel(ctx: Ctx, x: number, y: number, w: number, h: number): SceneElement[] {
  const { p } = ctx;
  const royal = ctx.theme.archetype === 'royal';
  const arena = ctx.theme.archetype === 'arena';
  return [
    rect('Summary panel', x, y, w, h, linear(105, [rgba(p.bg, 0.96), 0], [rgba(p.bgAlt, 0.97), 1]), {
      role: 'panel',
      clipPath: ctx.theme.archetype === 'neon' ? `polygon(0 0, 100% 0, 96% 100%, 0 100%)` : undefined,
      style: {
        ...panelShadow(),
        radii: royal ? [2, 2, 2, 2] : arena ? [24, 24, 24, 24] : [8, 8, 8, 8],
        strokes: [{ id: 'sum-edge', color: rgba(p.accent, royal ? 0.7 : 0.4), width: royal ? 1.5 : 1 }],
      },
    }),
    rect('Summary accent', x, y, w * 0.55, 3, solid(p.accent), { role: 'accent' }),
    rect('Summary accent block', x + w - 90, y, 90, 3, solid(p.accent2)),
  ];
}

function battingSummary(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const x = 84;
  const y = 690;
  const w = 1280;
  const h = 322;
  const royal = ctx.theme.archetype === 'royal';
  return [
    ...summaryPanel(ctx, x, y, w, h),
    rect('Portrait frame', x + 22, y + 22, 236, h - 44, linear(135, [rgba(p.accent2, 0.35), 0], [rgba(p.bg, 0.6), 1]), {
      style: { radii: royal ? [4, 4, 4, 4] : [10, 10, 10, 10], strokes: [{ id: 'pf', color: rgba(p.accent, 0.45), width: 1 }] },
    }),
    image('Batter portrait', x + 30, y + 30, 220, h - 60, '{batter.portrait}'),
    rect('Portrait colour bar', x + 22, y + 22, 4, h - 44, solid('{batting.color}')),
    micro(ctx, 'Batting summary kicker', x + 292, y + 30, 500, 22, 'BATTING · {match.inningsLabel}', p.accent, 12),
    text('Batter name', x + 290, y + 54, 620, 58, '{batter.name}', {
      family: ctx.display, size: 46, weight: 600, color: p.ink, letterSpacing: 0.5,
    }),
    rect('Striker indicator', x + 924, y + 64, 84, 28, solid(p.accent2), {
      style: { radii: [14, 14, 14, 14] },
    }),
    text('On strike label', x + 924, y + 68, 84, 20, 'ON STRIKE', {
      family: ctx.body, size: 10, weight: 700, color: '#06141a', align: 'center', letterSpacing: 1.2,
    }),
    text('Batter role', x + 292, y + 112, 500, 28, '{batter.role} · {batting.name}', {
      family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1.4,
    }),
    rect('Batting divider', x + 292, y + 158, 900, 1, solid(rgba(p.ink, 0.12))),
    ...statTriplet(ctx, x + 292, y + 178, 120, 70, [
      { label: 'RUNS', value: '{batter.runs}', color: p.ink },
      { label: 'BALLS', value: '{batter.balls}' },
      { label: 'FOURS', value: '{batter.fours}' },
      { label: 'SIXES', value: '{batter.sixes}' },
      { label: 'STRIKE RATE', value: '{batter.sr}', color: p.accent },
    ], 'left', 46),
    text('Partnership line', x + 292, y + 268, 500, 26, 'PARTNERSHIP {partnership.runs} FROM {partnership.balls}', {
      family: ctx.body, size: 14, weight: 600, color: p.muted, letterSpacing: 1.8,
    }),
    text('Non striker line', x + 820, y + 268, 372, 26, 'NON-STRIKER  {nonStriker.name}  {nonStriker.runs} ({nonStriker.balls})', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.55), letterSpacing: 1, align: 'right',
    }),
  ];
}

function bowlingSummary(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const x = 84;
  const y = 690;
  const w = 1280;
  const h = 322;
  return [
    ...summaryPanel(ctx, x, y, w, h),
    rect('Bowler portrait frame', x + 22, y + 22, 236, h - 44, linear(135, [rgba(p.accent, 0.3), 0], [rgba(p.bg, 0.65), 1]), {
      style: { radii: ctx.theme.archetype === 'royal' ? [4, 4, 4, 4] : [10, 10, 10, 10], strokes: [{ id: 'bpf', color: rgba(p.accent2, 0.4), width: 1 }] },
    }),
    image('Bowler portrait', x + 30, y + 30, 220, h - 60, '{bowler.portrait}'),
    rect('Bowler colour bar', x + 22, y + 22, 4, h - 44, solid('{bowling.color}')),
    micro(ctx, 'Bowling summary kicker', x + 292, y + 30, 500, 22, 'BOWLING · {match.inningsLabel}', p.accent2, 12),
    text('Bowler name', x + 290, y + 54, 720, 58, '{bowler.name}', {
      family: ctx.display, size: 46, weight: 600, color: p.ink, letterSpacing: 0.5,
    }),
    rect('Current bowler indicator', x + 1010, y + 64, 104, 28, solid(p.accent), { style: { radii: [14, 14, 14, 14] } }),
    text('Current bowler label', x + 1010, y + 68, 104, 20, 'IN ATTACK', {
      family: ctx.body, size: 10, weight: 700, color: '#06141a', align: 'center', letterSpacing: 1.2,
    }),
    text('Bowler team line', x + 292, y + 112, 700, 28, '{bowler.role} · {bowling.name} · {match.format}', {
      family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1.2,
    }),
    rect('Bowling divider', x + 292, y + 158, 900, 1, solid(rgba(p.ink, 0.12))),
    ...statTriplet(ctx, x + 292, y + 178, 116, 52, [
      { label: 'OVERS', value: '{bowler.overs}' },
      { label: 'MAIDENS', value: '{bowler.maidens}' },
      { label: 'RUNS', value: '{bowler.runs}' },
      { label: 'WICKETS', value: '{bowler.wickets}', color: p.accent },
      { label: 'ECONOMY', value: '{bowler.economy}' },
      { label: 'DOTS', value: '{bowler.dots}' },
    ], 'left', 44),
    text('Bowling footnote', x + 292, y + 268, 900, 26, 'SPELL {bowler.overs}-{bowler.maidens}-{bowler.runs}-{bowler.wickets}  ·  ECONOMY {bowler.economy}  ·  BEST 3/18', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.5), letterSpacing: 1.6,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* PLAYER INTRO                                                        */
/* ------------------------------------------------------------------ */

function playerIntro(ctx: Ctx): SceneElement[] {
  const { p, theme } = ctx;
  const a = theme.archetype;
  if (a === 'royal') {
    return [
      rect('Royal portrait stage', 0, 0, 1920, 1080, linear(105, [rgba('#070b1e', 0.99), 0], [rgba('#0d1433', 0.99), 0.6], [rgba('#070b1e', 0.99), 1]), { role: 'panel' }),
      rect('Gold top rule', 0, 0, 1920, 4, solid(p.accent)),
      ellipse('Gold arch outer', 1030, 90, 760, 980, solid('transparent'), { style: { strokes: [{ id: 'arch', color: rgba(p.accent, 0.22), width: 2 }] } }),
      ellipse('Gold arch inner', 1080, 150, 660, 860, solid('transparent'), { style: { strokes: [{ id: 'arch2', color: rgba(p.accent, 0.45), width: 1 }] } }),
      text('Vertical jersey number', 940, 24, 900, 620, '{featured.jersey}', {
        family: ctx.numeric, size: 540, weight: 400, color: rgba(p.accent, 0.06), align: 'center',
      }),
      image('Feature portrait', 1040, 156, 700, 924, '{featured.portrait}', { role: 'portrait' }),
      rect('Portrait gold frame', 1030, 146, 720, 944, solid('transparent'), {
        style: { strokes: [{ id: 'frame', color: rgba(p.accent, 0.5), width: 1 }] },
      }),
      micro(ctx, 'Player intro kicker', 150, 176, 720, 28, 'PLAYER INTRODUCTION · {featured.team}', p.accent, 13),
      text('Jersey numeral', 150, 236, 420, 260, '{featured.jersey}', {
        family: ctx.numeric, size: 228, weight: 400, color: p.accent, lineHeight: 0.9,
      }),
      text('Featured player name', 148, 514, 820, 190, '{featured.name}', {
        family: ctx.display, size: 112, weight: 500, color: p.ink, lineHeight: 0.92, letterSpacing: 1,
      }),
      rect('Name gold rule', 150, 726, 420, 2, solid(p.accent)),
      text('Featured role', 150, 750, 700, 40, '{featured.role}  ·  {featured.teamName}', {
        family: ctx.body, size: 22, weight: 500, color: p.muted, letterSpacing: 2.6,
      }),
      ...statTriplet(ctx, 150, 830, 180, 40, [
        { label: 'MATCHES', value: '{featured.matches}' },
        { label: 'RUNS', value: '{featured.runs}' },
        { label: 'AVERAGE', value: '{featured.average}' },
        { label: 'STRIKE RATE', value: '{featured.sr}', color: p.accent },
      ], 'left', 54),
      text('Player intro footer', 150, 1008, 900, 26, 'CAREER  ·  BEST {featured.best}  ·  FIFTIES {featured.fifties}  ·  HUNDREDS {featured.hundreds}', {
        family: ctx.body, size: 13, weight: 500, color: rgba(p.ink, 0.45), letterSpacing: 1.8,
      }),
      text('Player intro side label', 1780, 520, 100, 500, 'ROYAL PREMIER', {
        family: ctx.body, size: 13, weight: 600, color: rgba(p.accent, 0.5), letterSpacing: 6, rotation: 90,
      }),
    ];
  }
  if (a === 'stadium') {
    return [
      rect('Stadium player background', 0, 0, 1920, 1080, solid('#0a0a0c'), { role: 'panel' }),
      rect('Stadium red field', 0, 0, 760, 1080, linear(160, [rgba('#221010', 1), 0], [rgba('#0a0a0c', 1), 1])),
      triangle('Stadium red shard', 700, 0, 280, 1080, solid(p.accent)),
      rect('Stadium diagonal 1', 620, 0, 34, 1080, solid(rgba('#ffffff', 0.1)), { rotation: 12 }),
      image('Stadium portrait', 110, 170, 720, 940, '{featured.portrait}', { role: 'portrait' }),
      micro(ctx, 'Stadium player kicker', 1000, 150, 760, 28, 'PLAYER INTRODUCTION · {featured.teamName}', p.accent, 13),
      text('Stadium jersey label', 1000, 190, 520, 200, '#{featured.jersey}', {
        family: ctx.numeric, size: 190, weight: 400, color: rgba(p.ink, 0.1),
      }),
      text('Stadium player name', 994, 386, 840, 240, '{featured.name}', {
        family: ctx.display, size: 142, weight: 400, color: p.ink, lineHeight: 0.88, letterSpacing: -1,
      }),
      rect('Stadium name rule', 1000, 634, 720, 10, solid(p.accent)),
      text('Stadium player meta', 1000, 662, 760, 36, '{featured.role}  /  {featured.country}  /  {featured.battingStyle}', {
        family: ctx.body, size: 20, weight: 600, color: p.muted, letterSpacing: 2.2,
      }),
      ...statTriplet(ctx, 1000, 760, 180, 36, [
        { label: 'MATCHES', value: '{featured.matches}' },
        { label: 'RUNS', value: '{featured.runs}' },
        { label: 'AVG', value: '{featured.average}' },
        { label: 'SR', value: '{featured.sr}', color: p.accent },
      ], 'left', 52),
      text('Stadium player footer', 1000, 1006, 800, 26, 'BEST {featured.best}  ·  {featured.fifties} FIFTIES  ·  {featured.hundreds} HUNDREDS', {
        family: ctx.body, size: 13, weight: 600, color: rgba(p.ink, 0.5), letterSpacing: 2,
      }),
    ];
  }
  if (a === 'arena') {
    return [
      rect('Arena player background', 0, 0, 1920, 1080, linear(140, [rgba('#0b0618', 1), 0], [rgba('#231040', 1), 0.55], [rgba('#080411', 1), 1]), { role: 'panel' }),
      ellipse('Arena orbit 1', 640, 60, 1400, 1400, solid('transparent'), { style: { strokes: [{ id: 'o1', color: rgba(p.accent, 0.22), width: 2 }] } }),
      ellipse('Arena orbit 2', 760, 180, 1160, 1160, solid('transparent'), { style: { strokes: [{ id: 'o2', color: rgba(p.accent2, 0.18), width: 1 }] } }),
      ellipse('Arena halo', 900, 230, 520, 520, radial([rgba(p.accent, 0.35), 0], [rgba(p.accent, 0), 1]), { opacity: 0.7 }),
      image('Arena portrait', 1030, 234, 700, 934, '{featured.portrait}', { role: 'portrait' }),
      rect('Arena portrait scrim', 1000, 0, 920, 1080, linear(90, [rgba('#0b0618', 0.75), 0], [rgba('#0b0618', 0), 0.38], [rgba('#0b0618', 0.35), 1])),
      micro(ctx, 'Arena player kicker', 150, 170, 800, 28, 'PLAYER INTRODUCTION · {featured.team}', p.accent2, 13),
      text('Arena jersey', 150, 220, 560, 300, '{featured.jersey}', {
        family: ctx.numeric, size: 260, weight: 700, color: rgba(p.ink, 0.06),
      }),
      text('Arena player name', 146, 430, 900, 240, '{featured.name}', {
        family: ctx.display, size: 128, weight: 600, color: p.ink, lineHeight: 0.9, letterSpacing: 1,
      }),
      rect('Arena name line', 150, 686, 560, 3, linear(90, [p.accent, 0], [p.accent2, 1])),
      text('Arena role', 150, 712, 700, 36, '{featured.role}  ·  {featured.teamName}', {
        family: ctx.body, size: 21, weight: 500, color: p.muted, letterSpacing: 2.4,
      }),
      ...statTriplet(ctx, 150, 808, 180, 38, [
        { label: 'MATCHES', value: '{featured.matches}' },
        { label: 'RUNS', value: '{featured.runs}' },
        { label: 'AVG', value: '{featured.average}' },
        { label: 'SR', value: '{featured.sr}', color: p.accent2 },
      ], 'left', 50),
      text('Arena footer', 150, 1008, 900, 26, 'CAREER NUMBERS  ·  BEST {featured.best}  ·  {featured.wickets} WICKETS', {
        family: ctx.body, size: 13, weight: 500, color: rgba(p.ink, 0.5), letterSpacing: 2,
      }),
    ];
  }
  return [
    rect('Neon player background', 0, 0, 1920, 1080, linear(180, [rgba('#050c11', 1), 0], [rgba('#071a24', 1), 1]), { role: 'panel' }),
    rect('Neon player diagonal', -100, 0, 780, 1080, linear(150, [rgba(p.accent, 0.34), 0], [rgba(p.accent, 0), 1]), {
      clipPath: 'polygon(0 0, 100% 0, 62% 100%, 0 100%)',
    }),
    rect('Neon orange wedge', 620, 0, 280, 1080, linear(160, [rgba(p.accent2, 0.26), 0], [rgba(p.accent2, 0), 1]), {
      clipPath: 'polygon(0 0, 100% 0, 34% 100%, 0 100%)',
    }),
    rect('Neon grid line 1', 0, 210, 1920, 1, solid(rgba(p.accent, 0.14))),
    rect('Neon grid line 2', 0, 860, 1920, 1, solid(rgba(p.accent, 0.14))),
    text('Neon background number', 660, 40, 1250, 620, '{featured.jersey}', {
      family: ctx.numeric, size: 540, weight: 700, color: rgba(p.accent, 0.05), align: 'right',
    }),
    image('Neon portrait', 690, 190, 720, 900, '{featured.portrait}', { role: 'portrait' }),
    rect('Neon portrait bar', 670, 190, 4, 900, solid(p.accent), { role: 'accent' }),
    micro(ctx, 'Neon player kicker', 150, 186, 760, 28, 'PLAYER INTRODUCTION · {featured.team}', p.accent, 13),
    text('Neon jersey', 150, 220, 560, 280, '{featured.jersey}', {
      family: ctx.numeric, size: 236, weight: 700, color: rgba(p.accent, 0.16),
    }),
    text('Neon player name', 146, 452, 820, 220, '{featured.name}', {
      family: ctx.display, size: 122, weight: 700, color: p.ink, lineHeight: 0.9, letterSpacing: -1,
    }),
    rect('Neon name rule', 150, 680, 420, 4, solid(p.accent)),
    text('Neon role', 150, 706, 680, 36, '{featured.role}  ·  {featured.teamName}', {
      family: ctx.body, size: 21, weight: 500, color: p.muted, letterSpacing: 2.6,
    }),
    ...statTriplet(ctx, 150, 800, 170, 36, [
      { label: 'MATCHES', value: '{featured.matches}' },
      { label: 'RUNS', value: '{featured.runs}' },
      { label: 'AVG', value: '{featured.average}' },
      { label: 'SR', value: '{featured.sr}', color: p.accent },
    ], 'left', 48),
    text('Neon footer', 150, 1006, 900, 28, 'BEST {featured.best}  ·  {featured.fifties} FIFTIES  ·  {featured.hundreds} HUNDREDS  ·  {featured.country}', {
      family: ctx.body, size: 13, weight: 500, color: rgba(p.ink, 0.5), letterSpacing: 1.8,
    }),
    text('Neon side label', 1660, 900, 220, 24, 'CAREER PROFILE', { family: ctx.body, size: 11, weight: 600, color: p.accent, letterSpacing: 4, align: 'right' }),
  ];
}

/* ------------------------------------------------------------------ */
/* TEAM INTRO                                                          */
/* ------------------------------------------------------------------ */

function teamIntro(ctx: Ctx): SceneElement[] {
  const { p, theme } = ctx;
  const royal = theme.archetype === 'royal';
  return [
    rect('Team intro background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 0.55], [rgba(p.bg, 0.99), 1]), { role: 'panel' }),
    rect('Team intro accent sweep', 0, 0, 1920, 6, solid(p.accent), { role: 'accent' }),
    micro(ctx, 'Team intro kicker', 0, 140, 1920, 28, 'TEAM INTRODUCTION · {match.tournament}', p.accent, 14, { align: 'center' }),
    text('Team intro title', 0, 176, 1920, 96, 'THE CONTEST', {
      family: ctx.display, size: 76, weight: 700, color: p.ink, align: 'center', letterSpacing: 6,
    }),
    image('Home intro crest', 250, 330, 330, 330, '{home.logo}', { role: 'team' }),
    image('Away intro crest', 1340, 330, 330, 330, '{away.logo}', { role: 'team' }),
    text('Home intro name', 120, 686, 620, 80, '{home.name}', {
      family: ctx.display, size: 52, weight: 700, color: p.ink, align: 'center', letterSpacing: 1,
    }),
    text('Away intro name', 1180, 686, 620, 80, '{away.name}', {
      family: ctx.display, size: 52, weight: 700, color: p.ink, align: 'center', letterSpacing: 1,
    }),
    text('Home intro record', 120, 760, 620, 28, '{home.short}  ·  {home.score} ({home.overs})', {
      family: ctx.body, size: 16, weight: 600, color: p.muted, align: 'center', letterSpacing: 1.8,
    }),
    text('Away intro record', 1180, 760, 620, 28, '{away.short}  ·  {away.score} ({away.overs})', {
      family: ctx.body, size: 16, weight: 600, color: p.muted, align: 'center', letterSpacing: 1.8,
    }),
    rect('Versus disc', 910, 426, 100, 100, solid(p.accent), { style: { radii: [50, 50, 50, 50] } }),
    text('Versus', 910, 460, 100, 28, 'VS', { family: ctx.display, size: 28, weight: 700, color: royal ? '#0a0d1f' : '#08090b', align: 'center', letterSpacing: 1 }),
    rect('Team intro divider', 760, 606, 400, 1, solid(rgba(p.accent, 0.4))),
    text('Team intro toss', 160, 846, 1600, 34, '{match.toss}', {
      family: ctx.body, size: 20, weight: 500, color: p.muted, align: 'center', letterSpacing: 1.8,
    }),
    text('Team intro footer', 0, 976, 1920, 28, 'PLAYING XI  ·  HEAD TO HEAD  ·  FORM GUIDE  ·  LIVE FROM {match.venue}', {
      family: ctx.body, size: 13, weight: 600, color: p.muted, align: 'center', letterSpacing: 2.6,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* TEAM COMPARISON                                                     */
/* ------------------------------------------------------------------ */

function teamCompare(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const rows = [
    ['POINTS', '{homeStats.points}', '{awayStats.points}'],
    ['WINS', '{homeStats.won}', '{awayStats.won}'],
    ['NET RUN RATE', '{homeStats.nrr}', '{awayStats.nrr}'],
    ['FORM', 'W W L W W', 'W L W W L'],
  ];
  return [
    rect('Comparison background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.98), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    micro(ctx, 'Comparison kicker', 0, 120, 1920, 26, 'HEAD TO HEAD · {match.tournament}', p.accent, 13, { align: 'center' }),
    text('Comparison title', 0, 154, 1920, 90, 'TALE OF THE TABLE', {
      family: ctx.display, size: 68, weight: 700, color: p.ink, align: 'center', letterSpacing: 3,
    }),
    image('Home compare crest', 210, 300, 200, 200, '{home.logo}'),
    image('Away compare crest', 1510, 300, 200, 200, '{away.logo}'),
    text('Home compare name', 120, 522, 380, 40, '{home.short}', {
      family: ctx.display, size: 30, weight: 600, color: p.ink, align: 'center', letterSpacing: 3,
    }),
    text('Away compare name', 1420, 522, 380, 40, '{away.short}', {
      family: ctx.display, size: 30, weight: 600, color: p.ink, align: 'center', letterSpacing: 3,
    }),
    rect('Compare centre line', 958, 300, 4, 560, solid(rgba(p.accent, 0.25))),
    ...rows.flatMap((row, i) => {
      const y = 320 + i * 132;
      return [
        text(`Compare label ${i}`, 760, y, 400, 28, row[0], {
          family: ctx.body, size: 12, weight: 600, color: p.muted, align: 'center', letterSpacing: 2.6,
        }),
        text(`Compare home ${i}`, 470, y + 34, 270, 54, row[1], {
          family: ctx.numeric, size: 42, weight: 700, color: p.ink, align: 'right',
        }),
        text(`Compare away ${i}`, 1180, y + 34, 270, 54, row[2], {
          family: ctx.numeric, size: 42, weight: 700, color: p.ink, align: 'left',
        }),
        rect(`Compare bar home ${i}`, 470, y + 96, 270 * (0.45 + i * 0.12), 4, solid('{home.color}')),
        rect(`Compare bar away ${i}`, 1180, y + 96, 270 * (0.72 - i * 0.1), 4, solid('{away.color}')),
      ];
    }),
    text('Compare footer', 0, 960, 1920, 28, 'STATISTICS FROM LEAGUE STAGE  ·  LAST FIVE MATCHES', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 2,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* PLAYING XI                                                          */
/* ------------------------------------------------------------------ */

function playingXI(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('XI background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    rect('XI top rule', 0, 0, 1920, 5, solid(p.accent)),
    micro(ctx, 'XI kicker', 0, 64, 1920, 24, 'PLAYING XI · {match.tournament} · {match.venue}', p.accent, 12, { align: 'center' }),
    text('XI title', 0, 96, 1920, 80, 'THE ELEVENS', {
      family: ctx.display, size: 62, weight: 700, color: p.ink, align: 'center', letterSpacing: 4,
    }),
    image('XI home crest', 190, 216, 92, 92, '{home.logo}'),
    text('XI home name', 300, 220, 540, 52, '{home.name}', { family: ctx.display, size: 36, weight: 600, color: p.ink, letterSpacing: 1 }),
    micro(ctx, 'XI home meta', 302, 272, 460, 22, '{home.short} · CAPTAIN {homeXI.0.name}', p.muted, 11),
    image('XI away crest', 1040, 216, 92, 92, '{away.logo}'),
    text('XI away name', 1150, 220, 540, 52, '{away.name}', { family: ctx.display, size: 36, weight: 600, color: p.ink, letterSpacing: 1 }),
    micro(ctx, 'XI away meta', 1152, 272, 460, 22, '{away.short} · CAPTAIN {awayXI.0.name}', p.muted, 11),
    rect('XI divider', 940, 216, 1, 740, solid(rgba(p.ink, 0.14))),
    ...Array.from({ length: 11 }, (_, i) => {
      const y = 330 + i * 61;
      return [
        text(`Home XI number ${i + 1}`, 188, y, 44, 26, String(i + 1).padStart(2, '0'), {
          family: ctx.numeric, size: 14, weight: 600, color: rgba(p.accent, 0.75), align: 'right', letterSpacing: 1,
        }),
        text(`Home XI player ${i + 1}`, 248, y - 4, 440, 32, `{homeXI.${i}.name}`, {
          family: ctx.body, size: 21, weight: 500, color: p.ink, letterSpacing: 0.2,
        }),
        text(`Home XI role ${i + 1}`, 700, y - 1, 210, 24, `{homeXI.${i}.role}`, {
          family: ctx.body, size: 11, weight: 500, color: p.muted, align: 'right', letterSpacing: 1.4,
        }),
        text(`Away XI number ${i + 1}`, 998, y, 44, 26, String(i + 1).padStart(2, '0'), {
          family: ctx.numeric, size: 14, weight: 600, color: rgba(p.accent2, 0.75), align: 'right', letterSpacing: 1,
        }),
        text(`Away XI player ${i + 1}`, 1058, y - 4, 440, 32, `{awayXI.${i}.name}`, {
          family: ctx.body, size: 21, weight: 500, color: p.ink, letterSpacing: 0.2,
        }),
        text(`Away XI role ${i + 1}`, 1510, y - 1, 210, 24, `{awayXI.${i}.role}`, {
          family: ctx.body, size: 11, weight: 500, color: p.muted, align: 'right', letterSpacing: 1.4,
        }),
      ];
    }).flat(),
    text('XI footer', 0, 1034, 1920, 24, 'SUBMITTED SQUAD · 11 PLAYERS PER SIDE · IMPACT SUBSTITUTES AVAILABLE', {
      family: ctx.body, size: 11, weight: 500, color: rgba(p.ink, 0.4), align: 'center', letterSpacing: 2,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* POINTS TABLE                                                        */
/* ------------------------------------------------------------------ */

function pointsTable(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  const cols = [
    { key: 'team', label: 'TEAM', x: 342, w: 340, align: 'left' as const },
    { key: 'played', label: 'P', x: 760, w: 70, align: 'center' as const },
    { key: 'won', label: 'W', x: 840, w: 70, align: 'center' as const },
    { key: 'lost', label: 'L', x: 920, w: 70, align: 'center' as const },
    { key: 'noResult', label: 'NR', x: 1000, w: 70, align: 'center' as const },
    { key: 'points', label: 'PTS', x: 1110, w: 90, align: 'center' as const },
    { key: 'nrr', label: 'NRR', x: 1240, w: 130, align: 'center' as const },
    { key: 'qualified', label: 'Q', x: 1440, w: 70, align: 'center' as const },
  ];
  return [
    rect('Table background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    rect('Table top rule', 0, 0, 1920, 5, solid(p.accent)),
    micro(ctx, 'Table kicker', 0, 78, 1920, 24, 'GROUP STAGE · MATCH 24 OF 30', p.accent, 12, { align: 'center' }),
    text('Table title', 0, 110, 1920, 86, 'POINTS TABLE', {
      family: ctx.display, size: 64, weight: 700, color: p.ink, align: 'center', letterSpacing: 4,
    }),
    rect('Table panel', 200, 220, 1520, 760, solid(rgba(p.bgAlt, 0.72)), {
      role: 'panel',
      style: { radii: [6, 6, 6, 6], strokes: [{ id: 'tp', color: rgba(p.ink, 0.12), width: 1 }] },
    }),
    ...cols.map((c) =>
      text(`Column ${c.label}`, c.x, 248, c.w, 24, c.label, {
        family: ctx.body, size: 12, weight: 700, color: p.muted, align: c.align, letterSpacing: 2,
      }),
    ),
    rect('Table header rule', 232, 286, 1456, 1, solid(rgba(p.accent, 0.5))),
    ...Array.from({ length: 5 }, (_, i) => {
      const y = 310 + i * 118;
      return [
        rect(`Row background ${i + 1}`, 220, y, 1480, 104, solid(i === 0 ? rgba(p.accent, 0.09) : rgba(p.ink, i % 2 ? 0.025 : 0.045)), {
          role: 'row',
          style: i === 0 ? { strokes: [{ id: 'lead', color: rgba(p.accent, 0.35), width: 1 }] } : undefined,
        }),
        text(`Position ${i + 1}`, 248, y + 34, 52, 34, String(i + 1).padStart(2, '0'), {
          family: ctx.numeric, size: 24, weight: 700, color: i < 2 ? p.accent : p.muted, align: 'center',
        }),
        text(`Team ${i + 1}`, 342, y + 24, 340, 36, `{points.${i}.team}`, {
          family: ctx.display, size: 27, weight: 600, color: p.ink, letterSpacing: 1.5,
        }),
        text(`Team full name ${i + 1}`, 342, y + 60, 340, 24, `{points.${i}.fullName}`, {
          family: ctx.body, size: 11, weight: 500, color: p.muted, letterSpacing: 0.6,
        }),
        ...cols.slice(1).map((c) =>
          text(`Cell ${c.key} ${i + 1}`, c.x, y + 34, c.w, 36, `{points.${i}.${c.key}}`, {
            family: c.key === 'nrr' || c.key === 'points' ? ctx.numeric : ctx.body,
            size: c.key === 'points' ? 28 : 19,
            weight: c.key === 'points' ? 700 : 500,
            color: c.key === 'points' ? (i < 2 ? p.accent : p.ink) : c.key === 'qualified' ? p.accent2 : p.ink,
            align: c.align,
            letterSpacing: c.key === 'nrr' ? 0 : 0.6,
          }),
        ),
      ];
    }).flat(),
    text('Legend', 0, 1012, 1920, 24, 'TOP TWO QUALIFY FOR THE FINAL  ·  NRR = NET RUN RATE  ·  UPDATED AFTER EVERY MATCH', {
      family: ctx.body, size: 11, weight: 500, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 2,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* TOSS / RESULT / MATCH INFO                                          */
/* ------------------------------------------------------------------ */

function toss(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Toss background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.99), 1]), { role: 'panel' }),
    micro(ctx, 'Toss kicker', 0, 120, 1920, 24, 'TOSS · {match.venue} · {match.format}', p.accent, 12, { align: 'center' }),
    text('Toss title', 0, 158, 1920, 90, 'THE COIN FLIP', {
      family: ctx.display, size: 68, weight: 700, color: p.ink, align: 'center', letterSpacing: 4,
    }),
    circle('Coin outer', 860, 300, 200, linear(135, [p.accent, 0], [rgba(p.accent2, 0.95), 1]), {
      style: { strokes: [{ id: 'coin', color: rgba(p.ink, 0.35), width: 3 }], shadow: { x: 0, y: 20, blur: 40, spread: -8, color: 'rgba(0,0,0,0.6)' } },
    }),
    circle('Coin inner', 880, 320, 160, solid(rgba(p.bg, 0.75)), { style: { strokes: [{ id: 'coin2', color: rgba(p.accent, 0.6), width: 1 }] } }),
    text('Coin mark', 880, 370, 160, 60, 'C', { family: ctx.display, size: 52, weight: 700, color: p.accent, align: 'center' }),
    image('Toss home crest', 350, 460, 200, 200, '{home.logo}'),
    image('Toss away crest', 1370, 460, 200, 200, '{away.logo}'),
    text('Toss home name', 250, 676, 400, 40, '{home.short}', { family: ctx.display, size: 30, weight: 600, color: p.ink, align: 'center', letterSpacing: 2 }),
    text('Toss away name', 1270, 676, 400, 40, '{away.short}', { family: ctx.display, size: 30, weight: 600, color: p.ink, align: 'center', letterSpacing: 2 }),
    text('Toss statement', 0, 748, 1920, 90, '{match.toss}', {
      family: ctx.display, size: 54, weight: 600, color: p.accent, align: 'center', lineHeight: 1.1,
    }),
    text('Toss decision', 0, 852, 1920, 34, 'DECISION LOCKED · TEAMS CONFIRMED · PLAY STARTS IN 4 MINUTES', {
      family: ctx.body, size: 13, weight: 600, color: p.muted, align: 'center', letterSpacing: 2.4,
    }),
    ...statTriplet(ctx, 560, 918, 240, 30, [
      { label: 'VENUE', value: '{match.venue}' },
      { label: 'PITCH', value: 'BATTING PARADISE' },
      { label: 'DEW FACTOR', value: 'HIGH' },
    ], 'center', 20),
  ];
}

function matchResult(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Result background', 0, 0, 1920, 1080, radial([rgba(p.bgAlt, 1), 0], [rgba(p.bg, 0.99), 0.7], [rgba(p.bg, 1), 1]), { role: 'panel' }),
    rect('Result accent rule', 0, 0, 1920, 6, solid(p.accent)),
    micro(ctx, 'Result kicker', 0, 150, 1920, 26, 'MATCH RESULT · {match.tournament}', p.accent, 13, { align: 'center' }),
    text('Result title', 0, 188, 1920, 96, 'MATCH RESULT', {
      family: ctx.display, size: 64, weight: 700, color: p.ink, align: 'center', letterSpacing: 8,
    }),
    image('Result winner crest', 830, 320, 260, 260, '{winner.logo}', { role: 'team' }),
    text('Result winner', 0, 620, 1920, 130, '{winner.name}', {
      family: ctx.display, size: 96, weight: 700, color: p.ink, align: 'center', letterSpacing: 2,
    }),
    text('Result margin', 0, 748, 1920, 54, '{match.result}', {
      family: ctx.display, size: 34, weight: 500, color: p.accent, align: 'center', letterSpacing: 2,
    }),
    text('Result score line', 0, 824, 1920, 40, '{home.score} ({home.overs})  ·  {away.score} ({away.overs})', {
      family: ctx.numeric, size: 26, weight: 600, color: p.muted, align: 'center', letterSpacing: 2,
    }),
    text('Result footer', 0, 934, 1920, 26, 'POST-MATCH PRESENTATION · PLAYER OF THE MATCH TO FOLLOW', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 2.4,
    }),
  ];
}

function matchInfo(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Info background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    micro(ctx, 'Info kicker', 150, 120, 900, 24, 'MATCH INFORMATION · {match.schedule}', p.accent, 12),
    text('Info title', 146, 158, 1100, 90, 'MATCH FILE', {
      family: ctx.display, size: 68, weight: 700, color: p.ink, letterSpacing: 3,
    }),
    rect('Info rule', 150, 268, 1620, 1, solid(rgba(p.accent, 0.45))),
    ...statTriplet(ctx, 150, 320, 300, 80, [
      { label: 'VENUE', value: '{match.venue}' },
      { label: 'CITY', value: '{match.city}' },
      { label: 'FORMAT', value: '{match.format}' },
    ], 'left', 28),
    ...statTriplet(ctx, 150, 490, 300, 80, [
      { label: 'GOVERNING BODY', value: '{match.tournament}' },
      { label: 'MATCH NUMBER', value: '24' },
      { label: 'START', value: '18:30 LOCAL' },
    ], 'left', 28),
    rect('Info divider', 900, 300, 1, 480, solid(rgba(p.ink, 0.14))),
    micro(ctx, 'Officials label', 960, 320, 700, 22, 'MATCH OFFICIALS', p.accent2, 11),
    text('Umpires', 960, 356, 760, 90, 'ON FIELD  {match.officials.umpires.0}', { family: ctx.body, size: 24, weight: 500, color: p.ink, lineHeight: 1.5 }),
    text('Umpires 2', 960, 410, 760, 90, '{match.officials.umpires.1}', { family: ctx.body, size: 24, weight: 500, color: p.ink }),
    text('Third umpire', 960, 490, 760, 32, 'THIRD UMPIRE  {match.officials.thirdUmpire}', { family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1.4 }),
    text('Referee', 960, 540, 760, 32, 'MATCH REFEREE  {match.officials.referee}', { family: ctx.body, size: 15, weight: 500, color: p.muted, letterSpacing: 1.4 }),
    rect('Pitch report panel', 960, 620, 760, 180, solid(rgba(p.accent, 0.08)), { style: { radii: [6, 6, 6, 6], strokes: [{ id: 'pitch', color: rgba(p.accent, 0.3), width: 1 }] } }),
    micro(ctx, 'Pitch report label', 988, 642, 500, 22, 'PITCH REPORT', p.accent, 11),
    text('Pitch report', 988, 674, 700, 110, '{match.pitch}', { family: ctx.body, size: 19, weight: 400, color: p.ink, lineHeight: 1.35 }),
    text('Info footer', 150, 992, 1620, 26, 'TEAM SHEETS  ·  TOSS  ·  PITCH  ·  OFFICIALS  ·  BROADCAST INFORMATION', {
      family: ctx.body, size: 11, weight: 500, color: rgba(p.ink, 0.4), letterSpacing: 2.2,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* EVENT GRAPHICS                                                      */
/* ------------------------------------------------------------------ */

function eventGraphic(ctx: Ctx, kind: 'four' | 'six' | 'wicket' | 'milestone'): SceneElement[] {
  const { p, theme } = ctx;
  const a = theme.archetype;
  const colours: Record<string, string> = {
    four: p.accent2,
    six: p.accent,
    wicket: '#ff3b46',
    milestone: '#f5c451',
  };
  const accent = colours[kind];
  const words: Record<string, string> = { four: 'FOUR', six: 'SIX', wicket: 'WICKET', milestone: 'MILESTONE' };
  const kicker: Record<string, string> = {
    four: 'BOUNDARY · 4 RUNS',
    six: 'MAXIMUM · 6 RUNS',
    wicket: 'BREAKTHROUGH',
    milestone: 'MILESTONE UNLOCKED',
  };
  const bigSize = kind === 'wicket' ? 250 : kind === 'milestone' ? 210 : 300;
  const angular = a === 'neon' || a === 'stadium';

  const shards: SceneElement[] = [];
  if (kind === 'six') {
    for (let i = 0; i < 7; i += 1) {
      shards.push(
        rect(`Burst ray ${i}`, 960 - 8, 80, 16, 410, linear(180, [rgba(accent, 0.7), 0], [rgba(accent, 0), 1]), {
          rotation: -60 + i * 20,
          style: { clipPath: 'polygon(40% 0, 60% 0, 100% 100%, 0 100%)' },
        }),
      );
    }
  }
  if (kind === 'wicket') {
    for (let i = 0; i < 5; i += 1) {
      shards.push(
        rect(`Wicket shard ${i}`, 200 + i * 320, 700 + (i % 2) * 60, 180, 4, solid(rgba(accent, 0.5)), { rotation: -24 + i * 12 }),
      );
    }
  }
  if (kind === 'four') {
    for (let i = 0; i < 4; i += 1) {
      shards.push(rect(`Boundary bar ${i}`, 120, 250 + i * 42, 90 + i * 22, 10, solid(rgba(accent, 0.85 - i * 0.15))));
    }
  }
  if (kind === 'milestone') {
    shards.push(
      ellipse('Milestone ring outer', 660, 150, 600, 600, solid('transparent'), {
        style: { strokes: [{ id: 'mr1', color: rgba(accent, 0.3), width: 2 }] },
      }),
      ellipse('Milestone ring inner', 710, 200, 500, 500, solid('transparent'), {
        style: { strokes: [{ id: 'mr2', color: rgba(accent, 0.55), width: 1 }] },
      }),
    );
  }

  return [
    rect('Event backdrop', 0, 0, 1920, 1080, radial([rgba(accent, 0.2), 0], [rgba(p.bg, 0.97), 0.55], [rgba(p.bg, 0.99), 1]), { role: 'panel' }),
    rect('Event top band', 0, 0, 1920, 8, solid(accent), { role: 'accent' }),
    rect('Event lower band', 0, 940, 1920, 4, solid(rgba(accent, 0.65))),
    ...shards,
    text('Event ghost title', 80, 90, 1760, 520, words[kind], {
      family: ctx.display, size: 520, weight: 800, color: rgba(accent, 0.055), align: 'center', lineHeight: 0.8,
    }),
    text('Event kicker', 0, 168, 1920, 32, kicker[kind], {
      family: ctx.body, size: 15, weight: 700, color: accent, align: 'center', letterSpacing: 6, bind: 'event.kicker',
    }),
    text('Event title', 90, 238, 1740, 360, '{event.title}', {
      family: ctx.display,
      size: kind === 'wicket' ? 258 : kind === 'milestone' ? 200 : 310,
      weight: 700,
      color: p.ink,
      align: 'center',
      lineHeight: 0.86,
      bind: 'event.title',
      textShadow: `0 10px 60px ${rgba(accent, 0.35)}`,
    }),
    rect('Event underline', 760, 648, 400, 6, linear(90, [rgba(accent, 0), 0], [accent, 0.5], [rgba(accent, 0), 1]), { role: 'line' }),
    text('Event player', 0, 690, 1920, 70, '{event.player}', {
      family: ctx.display, size: 54, weight: 600, color: p.ink, align: 'center', letterSpacing: 2,
    }),
    text('Event subtitle', 0, 768, 1920, 36, '{event.subtitle}', {
      family: ctx.body, size: 18, weight: 500, color: p.muted, align: 'center', letterSpacing: 2.6,
    }),
    text('Event detail', 0, 822, 1920, 28, '{event.detail}  ·  {match.venue}', {
      family: ctx.body, size: 13, weight: 600, color: rgba(p.ink, 0.55), align: 'center', letterSpacing: 2,
    }),
    rect('Event badge', 80, 70, 130, 36, solid(accent), {
      style: { radii: angular ? [2, 2, 2, 2] : [18, 18, 18, 18] },
    }),
    text('Event badge text', 80, 78, 130, 22, '{event.type}', {
      family: ctx.body, size: 11, weight: 700, color: '#0a0a0c', align: 'center', letterSpacing: 1.6,
    }),
    image('Event team crest', 1650, 62, 120, 120, '{batting.logo}'),
    text('Event brand label', 80, 1000, 1200, 24, '{match.tournament}  ·  LIVE', {
      family: ctx.body, size: 11, weight: 600, color: rgba(p.ink, 0.4), letterSpacing: 3,
    }),
  ];
}

function inningsBreak(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Break background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.99), 0], [rgba(p.bgAlt, 0.99), 1]), { role: 'panel' }),
    micro(ctx, 'Break kicker', 0, 180, 1920, 26, 'INNINGS BREAK · {match.tournament}', p.accent, 13, { align: 'center' }),
    text('Break title', 0, 220, 1920, 180, 'INNINGS BREAK', {
      family: ctx.display, size: 128, weight: 700, color: p.ink, align: 'center', letterSpacing: 4,
    }),
    text('Break score home', 300, 470, 520, 120, '{home.score}', {
      family: ctx.numeric, size: 96, weight: 700, color: p.ink, align: 'center',
    }),
    text('Break score away', 1100, 470, 520, 120, '{away.score}', {
      family: ctx.numeric, size: 96, weight: 700, color: p.ink, align: 'center',
    }),
    text('Break home label', 300, 590, 520, 36, '{home.short}  ·  {home.overs} OVERS', { family: ctx.body, size: 16, weight: 600, color: p.muted, align: 'center', letterSpacing: 2 }),
    text('Break away label', 1100, 590, 520, 36, '{away.short}  ·  {away.overs} OVERS', { family: ctx.body, size: 16, weight: 600, color: p.muted, align: 'center', letterSpacing: 2 }),
    text('Break vs', 860, 500, 200, 60, 'VS', { family: ctx.display, size: 40, weight: 700, color: p.accent, align: 'center', letterSpacing: 4 }),
    rect('Break divider', 760, 720, 400, 1, solid(rgba(p.ink, 0.3))),
    text('Break equation', 0, 752, 1920, 46, '{match.equation}', {
      family: ctx.display, size: 30, weight: 500, color: p.accent, align: 'center', letterSpacing: 2,
    }),
    text('Break footer', 0, 920, 1920, 26, 'TARGET {match.target}  ·  REQUIRED RATE {match.rrr}  ·  SECOND INNINGS TO FOLLOW', {
      family: ctx.body, size: 12, weight: 500, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 2,
    }),
  ];
}

function strategicTimeout(ctx: Ctx): SceneElement[] {
  const { p } = ctx;
  return [
    rect('Timeout background', 0, 0, 1920, 1080, linear(120, [rgba(p.bg, 0.98), 0], [rgba(p.bgAlt, 0.98), 1]), { role: 'panel' }),
    rect('Timeout accent', 0, 0, 1920, 6, solid(p.accent2), { role: 'accent' }),
    micro(ctx, 'Timeout kicker', 0, 200, 1920, 24, 'STRATEGIC TIMEOUT · {match.tournament}', p.accent2, 12, { align: 'center' }),
    text('Timeout title', 0, 236, 1920, 170, 'STRATEGIC TIMEOUT', {
      family: ctx.display, size: 112, weight: 700, color: p.ink, align: 'center', letterSpacing: 2,
    }),
    text('Timeout equation', 0, 440, 1920, 80, '{match.equation}', {
      family: ctx.display, size: 48, weight: 500, color: p.accent2, align: 'center',
    }),
    ...statTriplet(ctx, 600, 590, 220, 40, [
      { label: 'SCORE', value: '{batting.score}' },
      { label: 'OVERS', value: '{batting.overs}' },
      { label: 'RR', value: '{batting.rr}' },
      { label: 'RRR', value: '{match.rrr}' },
    ], 'center', 40),
    text('Timeout footer', 0, 820, 1920, 26, 'TEAMS RETURN IN 150 SECONDS', {
      family: ctx.body, size: 12, weight: 600, color: rgba(p.ink, 0.45), align: 'center', letterSpacing: 3,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* ASSEMBLY                                                            */
/* ------------------------------------------------------------------ */

function buildElements(ctx: Ctx): SceneElement[] {
  switch (ctx.key) {
    case 'scoreboard':
      if (ctx.theme.archetype === 'royal') return scoreboardRoyal(ctx);
      if (ctx.theme.archetype === 'stadium') return scoreboardStadium(ctx);
      if (ctx.theme.archetype === 'arena') return scoreboardArena(ctx);
      return scoreboardNeon(ctx);
    case 'compact-scoreboard':
      return compactScoreboard(ctx);
    case 'replay':
      return replayGraphic(ctx);
    case 'batting-summary':
      return battingSummary(ctx);
    case 'bowling-summary':
      return bowlingSummary(ctx);
    case 'player-intro':
      return playerIntro(ctx);
    case 'team-intro':
      return teamIntro(ctx);
    case 'team-compare':
      return teamCompare(ctx);
    case 'playing-xi':
      return playingXI(ctx);
    case 'points-table':
      return pointsTable(ctx);
    case 'toss':
      return toss(ctx);
    case 'match-result':
      return matchResult(ctx);
    case 'match-info':
      return matchInfo(ctx);
    case 'event-four':
      return eventGraphic(ctx, 'four');
    case 'event-six':
      return eventGraphic(ctx, 'six');
    case 'event-wicket':
      return eventGraphic(ctx, 'wicket');
    case 'event-milestone':
      return eventGraphic(ctx, 'milestone');
    case 'innings-break':
      return inningsBreak(ctx);
    case 'strategic-timeout':
      return strategicTimeout(ctx);
    default:
      return [];
  }
}

const EVENT_KEYS: GraphicKey[] = ['event-four', 'event-six', 'event-wicket', 'event-milestone'];

function appendAutoOutro(animations: AnimationTrack[], elements: SceneElement[], duration: number): AnimationTrack[] {
  const outStart = Math.max(0.6, duration - 0.5);
  const next = animations.map((track) => {
    const el = elements.find((e) => e.id === track.elementId);
    if (!el) return track;
    const existing = track.keyframes.filter((k) => k.time < outStart - 0.01);
    const base = { x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity, scale: 1 };
    return {
      ...track,
      name: track.name.includes('in/out') ? track.name : `${track.name} · in/out`,
      keyframes: [
        ...existing,
        kf(outStart, base, 'none'),
        kf(duration, { ...base, y: el.y - 36, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
      ].sort((a, b) => a.time - b.time),
    };
  });
  elements.forEach((el) => {
    if (!el.visible || next.some((t) => t.elementId === el.id)) return;
    const base = { x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity, scale: 1 };
    next.push({
      id: uid('track'),
      elementId: el.id,
      name: `Out · ${el.name}`,
      keyframes: [
        kf(0, base, 'none'),
        kf(outStart, base, 'none'),
        kf(duration, { ...base, y: el.y - 36, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
      ],
    });
  });
  return next;
}

function buildAnimations(ctx: Ctx, elements: SceneElement[]): AnimationTrack[] {
  const byRole = (role: string) => elements.filter((e) => e.role === role);
  const first = elements[0];
  const tracks: AnimationTrack[] = [];
  const isEvent = EVENT_KEYS.includes(ctx.key as GraphicKey);

  if (isEvent) {
    const title = elements.find((e) => e.bind === 'event.title');
    const kicker = elements.find((e) => e.bind === 'event.kicker');
    const player = elements.find((e) => e.bind === 'event.player');
    const crest = elements.find((e) => e.name === 'Event team crest');
    const backdrop = elements[0];
    if (backdrop) tracks.push(entrance(backdrop, { duration: 0.5, dx: -40, easing: 'power2.out' }));
    if (title) {
      if (ctx.key === 'event-six') {
        tracks.push(
          track(title, 'Six detonation', [
            kf(0, { x: title.x, y: title.y, opacity: 0, scale: 3.1, rotation: -5, blur: 34 }, 'none'),
            kf(0.12, { x: title.x, y: title.y, opacity: 1, scale: 0.9, rotation: 2, blur: 0 }, 'none'),
            kf(0.24, { x: title.x, y: title.y, opacity: 1, scale: 1.06, rotation: 0 }, 'power2.out'),
            kf(0.4, { x: title.x, y: title.y, opacity: 1, scale: 1 }, 'power2.out'),
          ]),
        );
      } else if (ctx.key === 'event-wicket') {
        tracks.push(
          track(title, 'Wicket drop', [
            kf(0, { x: title.x, y: title.y - 300, opacity: 0, scale: 1.35, rotation: 4, blur: 10 }, 'none'),
            kf(0.2, { x: title.x, y: title.y + 22, opacity: 1, scale: 0.97, rotation: 0, blur: 0 }, 'none'),
            kf(0.32, { x: title.x, y: title.y, opacity: 1, scale: 1 }, 'power4.out'),
          ]),
        );
      } else if (ctx.key === 'event-four') {
        tracks.push(
          track(title, 'Boundary streak', [
            kf(0, { x: title.x + 380, y: title.y, opacity: 0, scale: 0.9, rotation: 3, blur: 18 }, 'none'),
            kf(0.16, { x: title.x - 14, y: title.y, opacity: 1, scale: 1.01, rotation: 0, blur: 0 }, 'none'),
            kf(0.3, { x: title.x, y: title.y, opacity: 1, scale: 1 }, 'power3.out'),
          ]),
        );
      } else {
        tracks.push(
          track(title, 'Milestone bloom', [
            kf(0, { x: title.x, y: title.y + 60, opacity: 0, scale: 0.55, blur: 22 }, 'none'),
            kf(0.55, { x: title.x, y: title.y, opacity: 1, scale: 1.03, blur: 0 }, 'power2.inOut'),
            kf(0.8, { x: title.x, y: title.y, opacity: 1, scale: 1 }, 'power2.out'),
          ]),
        );
      }
    }
    if (kicker) tracks.push(entrance(kicker, { delay: ctx.key === 'event-milestone' ? 0.5 : 0.26, duration: 0.5, dy: 16 }));
    if (player) tracks.push(entrance(player, { delay: ctx.key === 'event-four' ? 0.3 : 0.4, duration: 0.6, dx: -70 }));
    if (crest) tracks.push(entrance(crest, { delay: 0.44, duration: 0.5, scale: 0.6, easing: 'back.out(1.7)' }));
    const subtitle = elements.find((e) => e.bind === 'event.subtitle');
    if (subtitle) tracks.push(entrance(subtitle, { delay: 0.52, duration: 0.5 }));
    const badge = elements.find((e) => e.name === 'Event badge');
    if (badge) tracks.push(entrance(badge, { delay: 0.18, duration: 0.4, dx: -40 }));
    elements
      .filter((e) => e.name.startsWith('Burst ray') || e.name.startsWith('Wicket shard') || e.name.startsWith('Boundary bar') || e.name.startsWith('Milestone ring'))
      .forEach((el, i) => {
        if (i < 10) {
          const delay = ctx.key === 'event-milestone' ? 0.08 + i * 0.05 : ctx.key === 'event-four' ? i * 0.025 : 0.12 + i * 0.035;
          tracks.push(entrance(el, { delay, duration: 0.6, scale: 0.2, easing: 'back.out(1.7)' }));
        }
      });
    return tracks;
  }

  if (first) tracks.push(entrance(first, { duration: 0.6, dx: -80, easing: 'power3.out' }));
  byRole('accent').slice(0, 8).forEach((el, i) => {
    tracks.push(entrance(el, { delay: 0.08 + i * 0.05, duration: 0.5, dx: i % 2 ? 40 : -40 }));
  });
  byRole('team').slice(0, 8).forEach((el, i) => {
    tracks.push(entrance(el, { delay: 0.14 + i * 0.05, duration: 0.65, dy: 30, scale: 0.94 }));
  });
  byRole('portrait').forEach((el) => tracks.push(entrance(el, { delay: 0.12, duration: 0.85, dx: 70, opacity: 0 })));
  const textEls = elements.filter((e) => e.type === 'text' && e.role !== 'accent');
  const primary = textEls.filter((e) => (e.style.fontSize ?? 0) >= 40).slice(0, 9);
  primary.forEach((el, i) => {
    tracks.push(entrance(el, { delay: 0.2 + i * 0.045, duration: 0.7, dy: 22, easing: 'power3.out' }));
  });
  byRole('line').slice(0, 6).forEach((el, i) => {
    tracks.push(
      track(el, `Wipe · ${el.name}`, [
        kf(0, { x: el.x, y: el.y, w: 0, opacity: 0 }, 'none'),
        kf(0.22 + i * 0.08, { x: el.x, y: el.y, w: el.w, opacity: 1 }, 'power4.out'),
      ]),
    );
  });
  byRole('footer').forEach((el) => tracks.push(entrance(el, { delay: 0.3, duration: 0.6, dy: 40 })));
  byRole('row').slice(0, 6).forEach((el, i) => tracks.push(entrance(el, { delay: 0.18 + i * 0.055, duration: 0.5, dx: -50 })));
  if (isEvent) {
    elements
      .filter((e) => e.name.startsWith('Burst ray'))
      .forEach((el, i) => tracks.push(entrance(el, { delay: 0.1 + i * 0.04, duration: 0.7, scale: 0.3 })));
  }
  return tracks;
}

const DURATIONS: Partial<Record<GraphicKey, number>> = {
  scoreboard: 4.2,
  'compact-scoreboard': 3.6,
  replay: 4.2,
  'batting-summary': 4,
  'bowling-summary': 4,
  'player-intro': 4.6,
  'team-intro': 4.4,
  'team-compare': 4.2,
  'playing-xi': 4.6,
  'points-table': 4.8,
  toss: 4,
  'match-result': 4.6,
  'match-info': 4.2,
  'event-four': 4,
  'event-six': 4.4,
  'event-wicket': 4.2,
  'event-milestone': 4.6,
  'innings-break': 4,
  'strategic-timeout': 4,
};

export function buildGraphic(theme: Theme, key: GraphicKey): Graphic {
  beginGraphic(key);
  if (isReplayGraphic(key)) return buildReplayGraphic(theme, key);
  const ctx: Ctx = {
    theme,
    p: theme.palette,
    key,
    display: fontOf(theme, 'display'),
    body: fontOf(theme, 'body'),
    numeric: fontOf(theme, 'numeric'),
  };
  const elements = buildElements(ctx);
  let animations = buildAnimations(ctx, elements);
  const duration = DURATIONS[key] ?? 4;
  const persistent = key === 'scoreboard' || key === 'compact-scoreboard' || key === 'batting-summary' || key === 'bowling-summary';
  if (!persistent) {
    animations = appendAutoOutro(animations, elements, duration);
  }
  return {
    id: `graphic-${theme.id}-${key}`,
    key,
    name: GRAPHIC_LABELS[key],
    category: key.startsWith('event') ? 'Match events' : key === 'points-table' ? 'Standings' : 'Match graphics',
    width: 1920,
    height: 1080,
    background: null,
    elements,
    animations,
    duration,
    fps: 60,
    preset: key.startsWith('event') ? 'event-slam' : theme.archetype === 'royal' ? 'mask-reveal' : theme.archetype === 'stadium' ? 'hard-slam' : 'broadcast-reveal',
    description: `${GRAPHIC_LABELS[key]} for ${theme.name}`,
    behavior: persistent ? 'persistent' : 'one-shot',
    group: GRAPHIC_GROUP[key],
  };
}

export function buildAllGraphics(theme: Theme): Graphic[] {
  const keys: GraphicKey[] = [
    'scoreboard',
    'compact-scoreboard',
    'replay',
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
    'innings-break',
    'strategic-timeout',
  ];
  return keys.map((key) => buildGraphic(theme, key));
}

export function emptyGraphic(key: string, size = { w: 1920, h: 1080 }): Graphic {
  beginGraphic(key);
  return {
    id: `graphic-${key}-${Date.now()}`,
    key,
    name: GRAPHIC_LABELS[key as GraphicKey] ?? key,
    category: 'Custom',
    width: size.w,
    height: size.h,
    background: null,
    elements: [
      rect('Background', 0, 0, size.w, size.h, linear(135, ['#0b1220', 0], ['#05070b', 1]), { locked: true }),
    ],
    animations: [],
    duration: 4,
    fps: 60,
    preset: 'broadcast-reveal',
    behavior: 'persistent',
  };
}

export function createBlankGraphic(theme: Theme, name: string, width = 1920, height = 1080): Graphic {
  const key = `custom-${Date.now().toString(36)}`;
  beginGraphic(key);
  const small = Math.min(width, height);
  const titleSize = Math.round(Math.max(36, Math.min(88, small * 0.075)));
  const pad = Math.round(width * 0.07);
  const elements: SceneElement[] = [
    rect('Panel', pad - 24, Math.round(height * 0.62), Math.round(width * 0.82), Math.round(height * 0.3), linear(120, [rgba(theme.palette.bg, 0.94), 0], [rgba(theme.palette.bgAlt, 0.96), 1]), {
      role: 'panel',
      style: {
        radii: [10, 10, 10, 10],
        strokes: [{ id: 'blank-panel', color: rgba(theme.palette.accent, 0.55), width: 1 }],
        shadow: { x: 0, y: 18, blur: 44, spread: -10, color: 'rgba(0,0,0,0.55)' },
      },
    }),
    rect('Accent rule', pad, Math.round(height * 0.7), Math.round(width * 0.12), 6, solid(theme.palette.accent), { role: 'accent' }),
    text('Title', pad, Math.round(height * 0.74), Math.round(width * 0.78), Math.round(titleSize * 1.25), name.toUpperCase(), {
      family: theme.fonts.display,
      size: titleSize,
      weight: 700,
      color: theme.palette.ink,
      letterSpacing: 1,
      role: 'title',
    }),
    text('Subtitle', pad, Math.round(height * 0.74) + Math.round(titleSize * 1.35), Math.round(width * 0.62), 32, 'Editable broadcast layout', {
      family: theme.fonts.body,
      size: 18,
      weight: 500,
      color: theme.palette.muted,
      letterSpacing: 2,
      role: 'content',
    }),
    text('Kicker', pad, Math.round(height * 0.67), Math.round(width * 0.45), 22, `${theme.name.toUpperCase()} · CUSTOM`, {
      family: theme.fonts.body,
      size: 13,
      weight: 600,
      color: theme.palette.accent,
      letterSpacing: 3,
      role: 'kicker',
    }),
  ];
  return {
    id: `graphic-${key}`,
    key,
    name,
    category: 'Custom',
    width,
    height,
    background: null,
    elements,
    // A blank canvas opens fully visible so the first thing the designer sees
    // is the layout they are about to edit. Motion is added deliberately.
    animations: [],
    duration: 4,
    fps: 60,
    preset: 'broadcast-reveal',
    description: `${name} custom broadcast layout`,
    behavior: 'persistent',
  };
}
