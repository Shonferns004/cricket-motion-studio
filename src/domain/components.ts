import type { AnimationTrack, SceneElement, Theme } from './types';
import { base, beginGraphic, circle, ellipse, group, image, kf, linear, line, path, polygon, rect, rgba, solid, text, track, triangle } from './scene';
import { crestById, portraitDataUrl } from './assets';

export interface BlockDefinition {
  id: string;
  name: string;
  category: 'Cricket blocks' | 'Primitives' | 'Type' | 'Overlays';
  description: string;
  build: (theme: Theme) => SceneElement;
}

const fresh = () => beginGraphic(`cmp-${Math.random().toString(36).slice(2, 7)}`);

function scoreBug(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Score bug component', 160, 140, 820, 144, [
    rect('Bug plate', 0, 0, 820, 128, linear(100, [rgba(p.bg, 0.95), 0], [rgba(p.bgAlt, 0.96), 1]), {
      clipPath: 'polygon(0 0, 100% 0, 98.5% 100%, 0 100%)',
      style: { strokes: [{ id: 'bug-edge', color: rgba(p.accent, 0.6), width: 1 }] },
    }),
    rect('Bug accent', 0, 0, 5, 128, solid(p.accent)),
    image('Bug home crest', 22, 26, 76, 76, '{home.logo}'),
    text('Bug home short', 116, 22, 190, 30, '{home.short}', { family: theme.fonts.display, size: 22, weight: 600, color: p.ink, letterSpacing: 1 }),
    text('Bug home score', 116, 46, 210, 56, '{home.score}', { family: theme.fonts.numeric, size: 48, weight: 700, color: p.ink }),
    text('Bug home overs', 330, 62, 120, 24, '({home.overs})', { family: theme.fonts.body, size: 13, color: p.muted }),
    rect('Bug divider', 468, 18, 1, 92, solid(rgba(p.ink, 0.16))),
    image('Bug away crest', 490, 26, 76, 76, '{away.logo}'),
    text('Bug away short', 584, 22, 190, 30, '{away.short}', { family: theme.fonts.display, size: 22, weight: 600, color: p.ink, letterSpacing: 1 }),
    text('Bug away score', 584, 46, 210, 56, '{away.score}', { family: theme.fonts.numeric, size: 48, weight: 700, color: p.ink }),
    text('Bug equation', 0, 134, 820, 26, '{match.equation}', { family: theme.fonts.body, size: 12, weight: 600, color: p.accent, letterSpacing: 1 }),
  ]);
}

function scorebar(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  const label = {
    family: theme.fonts.body, size: 13, weight: 700, color: '#3D4245', letterSpacing: 1.2,
  } as const;
  const figure = {
    family: theme.fonts.numeric, size: 20, weight: 700, color: '#1B1E20',
  } as const;
  const name = {
    family: theme.fonts.display, size: 20, weight: 700, color: '#1B1E20', letterSpacing: 0.4,
    style: { textTransform: 'uppercase' as const },
  };
  const chips: SceneElement = {
    ...base('this-over', 'This over chips', 1638, 111, 272, 36),
    over: {
      max: 6,
      size: 30,
      gap: 6,
      align: 'right',
      showLabel: false,
      boundaryColor: '#F0A93C',
      wicketColor: '#C4544F',
      extraColor: '#E8A317',
      chipColor: '#C6CACC',
      chipInk: '#1B1E20',
    },
  };
  return group('Scorebar component', 0, 930, 1920, 150, [
    rect('Scorebar panel', 0, 0, 1920, 150, linear(180, ['#FAFBFB', 0], ['#E2E5E6', 1]), {
      role: 'panel',
    }),
    rect('Scorebar lower band', 0, 108, 1920, 42, solid('#DDE1E2'), { role: 'panel' }),
    rect('Scorebar split line', 0, 107, 1920, 1, solid('#C4C8CA'), { role: 'accent' }),
    rect('Batting team block', 0, 0, 470, 108, solid('{batting.color}'), { role: 'team' }),
    text('Batting team name', 24, 28, 420, 54, '{batting.short}', {
      family: theme.fonts.display, size: 40, weight: 700, color: '#ffffff', letterSpacing: 0.6,
      style: { textTransform: 'uppercase' },
    }),
    text('Batting score', 490, 24, 190, 60, '{batting.score}', {
      family: theme.fonts.numeric, size: 56, weight: 700, color: '#16181A', letterSpacing: -1,
    }),
    text('Batting overs', 678, 42, 180, 28, '({batting.overs} Ov)', {
      family: theme.fonts.body, size: 22, weight: 600, color: '#2B2F31',
    }),
    rect('Split A', 820, 14, 1, 80, solid('#BFC4C6'), { role: 'accent' }),
    text('Batter one name', 844, 42, 190, 26, '{batter.name}', name),
    text('Batter one figures', 1036, 42, 88, 26, '{batter.runs} ({batter.balls})', { ...figure, align: 'right' }),
    {
      ...triangle('Striker marker', 826, 50, 11, 11, solid('#1B1E20')),
      rotation: 90,
      showIf: 'batter.onStrike',
    } as SceneElement,
    rect('Split B', 1142, 14, 1, 80, solid('#BFC4C6'), { role: 'accent' }),
    text('Batter two name', 1166, 42, 190, 26, '{nonStriker.name}', name),
    text('Batter two figures', 1358, 42, 80, 26, '{nonStriker.runs} ({nonStriker.balls})', { ...figure, align: 'right' }),
    rect('Split C', 1450, 14, 1, 80, solid('#BFC4C6'), { role: 'accent' }),
    text('Bowler name', 1474, 42, 196, 26, '{bowler.name}', name),
    text('Bowler figures', 1676, 42, 92, 26, '{bowler.wickets} - {bowler.runs}', figure),
    text('Run rate label', 20, 124, 190, 20, 'CURRENT RUN RATE', label),
    text('Run rate value', 216, 118, 90, 26, '{match.rr}', {
      family: theme.fonts.numeric, size: 19, weight: 700, color: '#141618',
    }),
    text('Projected label', 342, 124, 180, 20, 'PROJECTED SCORE', label),
    text('Projected value', 528, 118, 90, 26, '{match.projected}', {
      family: theme.fonts.numeric, size: 19, weight: 700, color: '#141618',
    }),
    text('Over label', 1592, 124, 42, 20, 'OV.', label),
    chips,
  ], { role: 'scorebar' });
}

function lowerThird(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Lower third component', 140, 820, 980, 190, [
    rect('Lower third plate', 0, 26, 980, 138, linear(100, [rgba(p.bg, 0.95), 0], [rgba(p.bgAlt, 0.97), 1]), {
      clipPath: 'polygon(0 0, 100% 0, 97% 100%, 0 100%)',
      style: { strokes: [{ id: 'lt-edge', color: rgba(p.accent, 0.45), width: 1 }] },
    }),
    rect('Lower third accent', 0, 26, 8, 138, solid(p.accent)),
    rect('Lower third tag', 28, 44, 150, 26, solid(p.accent2), { style: { radii: [3, 3, 3, 3] } }),
    text('Lower third tag text', 28, 49, 150, 16, 'MATCH UPDATE', { family: theme.fonts.body, size: 9, weight: 700, color: '#0a0c10', align: 'center', letterSpacing: 1.5 }),
    text('Lower third heading', 28, 78, 780, 46, 'A new chapter begins', { family: theme.fonts.display, size: 34, weight: 600, color: p.ink }),
    text('Lower third body', 28, 122, 860, 28, 'Subtitle line for broadcast context · editable text layer', { family: theme.fonts.body, size: 14, weight: 400, color: p.muted }),
    text('Lower third index', 900, 46, 60, 100, '01', { family: theme.fonts.numeric, size: 58, weight: 700, color: rgba(p.accent, 0.28), align: 'right' }),
  ]);
}

function teamBadge(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Team badge component', 820, 340, 280, 320, [
    circle('Badge disc', 20, 0, 240, linear(135, [rgba(p.accent, 0.22), 0], [rgba(p.bg, 0.8), 1]), {
      style: { strokes: [{ id: 'badge-ring', color: rgba(p.accent, 0.6), width: 2 }] },
    }),
    image('Badge crest', 60, 40, 160, 160, '{home.logo}'),
    text('Badge short name', 0, 218, 280, 40, '{home.short}', { family: theme.fonts.display, size: 28, weight: 700, color: p.ink, align: 'center', letterSpacing: 3 }),
    text('Badge record', 0, 256, 280, 26, '{home.score} · {home.overs} OV', { family: theme.fonts.body, size: 12, weight: 600, color: p.accent, align: 'center', letterSpacing: 1.4 }),
  ]);
}

function statRow(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Stat row component', 300, 680, 840, 110, [
    rect('Stat plate', 0, 0, 840, 96, solid(rgba(p.bg, 0.9)), { style: { radii: [6, 6, 6, 6], strokes: [{ id: 'stat-line', color: rgba(p.ink, 0.15), width: 1 }] } }),
    ...[0, 1, 2, 3].flatMap((i) => [
      text(`Stat label ${i}`, 24 + i * 205, 18, 170, 20, ['POWERPLAY', 'PARTNERSHIP', 'TARGET', 'REQ RATE'][i], { family: theme.fonts.body, size: 10, weight: 600, color: p.muted, letterSpacing: 1.6 }),
      text(`Stat value ${i}`, 24 + i * 205, 42, 170, 40, ['52/1', '{partnership.runs}', '{match.target}', '{match.rrr}'][i], { family: theme.fonts.numeric, size: 30, weight: 700, color: i === 3 ? p.accent : p.ink }),
    ]),
  ]);
}

function ticker(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Ticker component', 0, 1000, 1920, 56, [
    rect('Ticker bar', 0, 0, 1920, 56, solid(rgba(p.bg, 0.92))),
    rect('Ticker accent', 0, 0, 1920, 3, solid(p.accent)),
    text('Ticker label', 32, 18, 170, 22, 'LIVE · {match.tournament}', { family: theme.fonts.body, size: 10, weight: 700, color: p.accent, letterSpacing: 1.6 }),
    text('Ticker copy', 220, 16, 1500, 26, '{home.short} {home.score} ({home.overs})   ·   {away.short} {away.score} ({away.overs})   ·   {match.equation}', {
      family: theme.fonts.body, size: 14, weight: 500, color: p.ink, letterSpacing: 1.2,
    }),
  ]);
}

function eventBurst(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Event burst component', 560, 340, 800, 400, [
    circle('Burst core', 300, 60, 200, linear(135, [rgba(p.accent, 0.4), 0], [rgba(p.accent, 0.05), 1]), {
      style: { strokes: [{ id: 'burst-ring', color: rgba(p.accent, 0.7), width: 2 }] },
    }),
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      rect(`Burst ray ${i}`, 392, 0, 16, 430, linear(180, [rgba(p.accent, 0.65), 0], [rgba(p.accent, 0), 1]), {
        rotation: -60 + i * 24,
        style: { clipPath: 'polygon(40% 0, 60% 0, 100% 100%, 0 100%)' },
      }),
    ),
    text('Burst title', 0, 120, 800, 160, 'SIX', { family: theme.fonts.display, size: 150, weight: 700, color: p.ink, align: 'center', lineHeight: 0.9, textShadow: `0 8px 40px ${rgba(p.accent, 0.4)}` }),
  ]);
}

function pointsRow(theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  return group('Points row component', 240, 400, 1440, 64, [
    rect('Row plate', 0, 0, 1440, 64, solid(rgba(p.ink, 0.04)), { style: { radii: [4, 4, 4, 4] } }),
    text('Row position', 16, 18, 44, 26, '01', { family: theme.fonts.numeric, size: 18, weight: 700, color: p.accent, align: 'center' }),
    text('Row team', 80, 14, 260, 34, '{points.0.team}', { family: theme.fonts.display, size: 24, weight: 600, color: p.ink, letterSpacing: 1 }),
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      text(`Row value ${i}`, 520 + i * 130, 18, 100, 28, ['{points.0.played}', '{points.0.won}', '{points.0.lost}', '{points.0.noResult}', '{points.0.points}', '{points.0.nrr}'][i], {
        family: theme.fonts.numeric, size: 18, weight: 600, color: i === 4 ? p.accent : p.ink, align: 'center',
      }),
    ),
  ]);
}

export function buildParticleSplash(theme: Theme, centerX = 960, centerY = 720): { element: SceneElement; tracks: AnimationTrack[] } {
  beginGraphic(`cmp-splash-${Math.random().toString(36).slice(2, 7)}`);
  const size = 800;
  const cx = size / 2;
  const cy = size / 2;
  const count = 36;
  const colors = ['#FFFFFF', '#BFD3FF', theme.palette.accent, theme.palette.accent2];
  const particles: SceneElement[] = [];
  const tracks: AnimationTrack[] = [];

  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (i % 4) * 0.09;
    const distance = 160 + ((i * 61) % 170);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.55;
    const dotSize = 10 + (i % 6) * 3;
    const dot = circle(`Particle ${i + 1}`, cx - dotSize / 2, cy - dotSize / 2, dotSize, solid(colors[i % colors.length]));
    dot.dynamicColor = false;
    dot.style.opacity = 0.92;
    particles.push(dot);

    const baseX = cx - dotSize / 2;
    const baseY = cy - dotSize / 2;
    tracks.push(track(dot, `Particle ${i + 1}`, [
      kf(0, { x: baseX, y: baseY, opacity: 0, scale: 0.2 }, 'none'),
      kf(0.14 + (i % 6) * 0.012, { x: baseX + dx * 0.55, y: baseY + dy * 0.55, opacity: 1, scale: 1 }, 'power2.out'),
      kf(1 + (i % 5) * 0.04, { x: baseX + dx, y: baseY + dy, opacity: 0, scale: 0.45 }, 'power2.in'),
    ]));
  }

  const element = group('Particle splash', centerX - size / 2, centerY - size / 2, size, size, particles, { role: 'particles' });
  return { element, tracks };
}

export const BLOCKS: BlockDefinition[] = [
  { id: 'score-bug', name: 'Score bug', category: 'Cricket blocks', description: 'Live two-team score bug with crests and chase equation.', build: scoreBug },
  { id: 'scorebar', name: 'Scorebar', category: 'Cricket blocks', description: 'Full-width two-team broadcast scorebar with chase equation.', build: scorebar },
  { id: 'lower-third', name: 'Lower third', category: 'Cricket blocks', description: 'Anchored information plate with tag, heading and index.', build: lowerThird },
  { id: 'team-badge', name: 'Team badge', category: 'Cricket blocks', description: 'Crest, short name and current record.', build: teamBadge },
  { id: 'stat-row', name: 'Stat row', category: 'Cricket blocks', description: 'Four-up data strip bound to the match view.', build: statRow },
  { id: 'ticker', name: 'Live ticker', category: 'Overlays', description: 'Full-width live score ticker.', build: ticker },
  { id: 'event-burst', name: 'Event burst', category: 'Overlays', description: 'Radial event plate ready for SIX / FOUR / WICKET.', build: eventBurst },
  { id: 'points-row', name: 'Points row', category: 'Cricket blocks', description: 'Standings row with all league columns.', build: pointsRow },
];

export function primitiveBlock(kind: 'rect' | 'circle' | 'ellipse' | 'polygon' | 'triangle' | 'diamond' | 'star' | 'arrow' | 'line' | 'path', theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  const fill = solid(p.accent);
  switch (kind) {
    case 'circle':
      return circle('Circle', 860, 440, 220, fill, { style: { shadow: { x: 0, y: 20, blur: 50, spread: -10, color: 'rgba(0,0,0,0.5)' } } });
    case 'ellipse':
      return ellipse('Ellipse', 820, 480, 300, 180, fill, { style: { shadow: { x: 0, y: 20, blur: 50, spread: -10, color: 'rgba(0,0,0,0.5)' } } });
    case 'polygon':
      return polygon('Pentagon', 850, 410, 240, 230, fill);
    case 'triangle':
      return triangle('Triangle', 880, 420, 220, 220, fill);
    case 'diamond':
      return polygon('Diamond', 800, 420, 260, 260, fill, { clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' });
    case 'star':
      return polygon('Star', 780, 400, 300, 300, fill, { clipPath: 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)' });
    case 'arrow':
      return polygon('Arrow', 800, 450, 300, 160, fill, { clipPath: 'polygon(0 34%, 68% 34%, 68% 0, 100% 50%, 68% 100%, 68% 66%, 0 66%)' });
    case 'line':
      return line('Line', 860, 540, 320, 4, p.accent);
    case 'path':
      return path('Bezier path', 840, 400, 300, 220, 'M10 190 C 60 20, 180 20, 240 120 S 290 180, 290 200', {
        style: { fill: { type: 'solid', color: 'transparent' }, strokes: [{ id: 'bez', color: p.accent, width: 4 }] },
      });
    default:
      return rect('Rectangle', 820, 430, 300, 200, fill, {
        style: { radii: [8, 8, 8, 8], shadow: { x: 0, y: 20, blur: 44, spread: -8, color: 'rgba(0,0,0,0.55)' } },
      });
  }
}

export function typeBlock(kind: 'heading' | 'numeral' | 'label' | 'paragraph', theme: Theme): SceneElement {
  fresh();
  const p = theme.palette;
  if (kind === 'numeral') {
    return text('Numeral', 760, 380, 420, 220, '184', { family: theme.fonts.numeric, size: 200, weight: 700, color: p.ink, align: 'center', lineHeight: 0.9 });
  }
  if (kind === 'heading') {
    return text('Heading', 600, 430, 760, 100, 'MATCH CENTRE', { family: theme.fonts.display, size: 64, weight: 700, color: p.ink, align: 'center', letterSpacing: 2 });
  }
  if (kind === 'label') {
    return text('Micro label', 760, 470, 400, 30, 'LIVE FROM THE OVAL', { family: theme.fonts.body, size: 14, weight: 600, color: p.accent, align: 'center', letterSpacing: 3 });
  }
  return text('Paragraph', 660, 420, 600, 140, 'A supporting line of broadcast copy. Set the tone, name the moment, then get out of the way.', {
    family: theme.fonts.body, size: 22, weight: 400, color: p.muted, align: 'center', lineHeight: 1.4, uppercase: false,
  });
}

export const PORTRAIT_FALLBACK = portraitDataUrl(0);
export const CREST_FALLBACK = crestById('nova');
