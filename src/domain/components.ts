import type { SceneElement, Theme } from './types';
import { beginGraphic, circle, ellipse, group, image, linear, line, path, polygon, rect, rgba, solid, text, triangle } from './scene';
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
  return group('Scorebar component', 0, 760, 1920, 300, [    rect('Scorebar panel', 0, 0, 1920, 300, linear(90, [rgba(p.bg, 0.97), 0], [rgba(p.bgAlt, 0.98), 1]), {
      role: 'panel',
    }),
    rect('Scorebar top accent', 0, 0, 1920, 5, solid(p.accent), { role: 'accent' }),
    rect('Home team tint', 0, 5, 770, 295, linear(90, [rgba('{home.color}', 0.2), 0], [rgba(p.bg, 0), 1]), {
      role: 'team',
    }),
    rect('Away team tint', 1150, 5, 770, 295, linear(270, [rgba('{away.color}', 0.2), 0], [rgba(p.bg, 0), 1]), {
      role: 'team',
    }),
    image('Home crest', 54, 36, 148, 148, '{home.logo}', { role: 'team' }),
    text('Home short name', 224, 20, 420, 56, '{home.short}', {
      family: theme.fonts.display, size: 50, weight: 600, color: p.ink, letterSpacing: 1,
    }),
    text('Home score', 218, 74, 440, 132, '{home.score}', {
      family: theme.fonts.numeric, size: 118, weight: 700, color: p.ink, letterSpacing: -2,
    }),
    text('Home overs', 224, 208, 360, 28, 'OVERS {home.overs}  ·  RR {home.rr}', {
      family: theme.fonts.body, size: 17, weight: 500, color: p.muted, letterSpacing: 1.2,
    }),
    image('Away crest', 1718, 36, 148, 148, '{away.logo}', { role: 'team' }),
    text('Away short name', 1276, 20, 420, 56, '{away.short}', {
      family: theme.fonts.display, size: 50, weight: 600, color: p.ink, letterSpacing: 1, align: 'right',
    }),
    text('Away score', 1262, 74, 440, 132, '{away.score}', {
      family: theme.fonts.numeric, size: 118, weight: 700, color: p.ink, letterSpacing: -2, align: 'right',
    }),
    text('Away overs', 1336, 208, 360, 28, 'OVERS {away.overs}  ·  RR {away.rr}', {
      family: theme.fonts.body, size: 17, weight: 500, color: p.muted, letterSpacing: 1.2, align: 'right',
    }),
    rect('Equation block', 782, 0, 356, 300, solid(rgba(p.bg, 0.96)), {
      role: 'accent',
      style: {
        strokes: [
          { id: 'scorebar-centre-left', color: rgba(p.line, 0.8), width: 1 },
          { id: 'scorebar-centre-right', color: rgba(p.line, 0.8), width: 1 },
        ],
      },
    }),
    text('Format kicker', 800, 18, 320, 20, '{match.format}', {
      family: theme.fonts.body, size: 10, weight: 700, color: p.accent, letterSpacing: 1.8, align: 'center',
    }),
    text('Equation', 800, 46, 320, 96, '{match.equation}', {
      family: theme.fonts.display, size: 28, weight: 600, color: p.ink, align: 'center', lineHeight: 1,
    }),
    text('Required runs', 800, 148, 320, 70, '{match.required}', {
      family: theme.fonts.numeric, size: 58, weight: 700, color: p.accent, align: 'center',
    }),
    text('Balls remaining', 800, 220, 320, 20, 'RUNS FROM {match.ballsRemaining} BALLS', {
      family: theme.fonts.body, size: 10, weight: 600, color: p.muted, letterSpacing: 1.4, align: 'center',
    }),
    text('Scorebar footer', 40, 272, 1840, 20, 'TARGET {match.target}   ·   PARTNERSHIP {partnership.runs} ({partnership.balls})   ·   REQUIRED RATE {match.rrr}   ·   POWERPLAY {match.powerplay}', {
      family: theme.fonts.body, size: 11, weight: 600, color: p.accent, letterSpacing: 1.8, align: 'center',
    }),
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
