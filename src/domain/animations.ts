import type { AnimationTrack, AnimProps, EasingName, Graphic, Keyframe, SceneElement } from './types';
import { kf, track } from './scene';

export function easeValue(name: EasingName, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  switch (name) {
    case 'none':
      return clamped;
    case 'power2.inOut':
      return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'power2.out':
      return 1 - Math.pow(1 - clamped, 2);
    case 'power2.in':
      return clamped * clamped;
    case 'power3.in':
      return clamped * clamped * clamped;
    case 'power4.in':
      return Math.pow(clamped, 4);
    case 'power4.out':
      return 1 - Math.pow(1 - clamped, 4);
    case 'power3.out':
      return 1 - Math.pow(1 - clamped, 3);
    case 'back.out(1.7)': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
    }
    case 'elastic.out(1,0.5)': {
      const c4 = (2 * Math.PI) / 3;
      return clamped === 0 ? 0 : clamped === 1 ? 1 : Math.pow(2, -10 * clamped) * Math.sin((clamped * 10 - 0.75) * c4) + 1;
    }
    case 'steps(4)':
      return Math.ceil(clamped * 4) / 4;
    default:
      return 1 - Math.pow(1 - clamped, 3);
  }
}

export function sampleTrack(track: AnimationTrack, time: number): AnimProps | null {
  const frames = [...track.keyframes].sort((a, b) => a.time - b.time);
  if (!frames.length) return null;
  if (time <= frames[0].time) return { ...frames[0].props };
  if (time >= frames[frames.length - 1].time) return { ...frames[frames.length - 1].props };
  let a = frames[0];
  let b = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i += 1) {
    if (time >= frames[i].time && time <= frames[i + 1].time) {
      a = frames[i];
      b = frames[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.time - a.time);
  const raw = (time - a.time) / span;
  const eased = easeValue(b.easing, raw);
  const out: AnimProps = {};
  (['x', 'y', 'w', 'h', 'rotation', 'scale', 'scaleX', 'scaleY', 'skewX', 'skewY', 'opacity', 'blur'] as const).forEach((key) => {
    const av = a.props[key];
    const bv = b.props[key];
    if (av == null && bv == null) return;
    if (av == null) {
      out[key] = bv;
      return;
    }
    if (bv == null) {
      out[key] = av;
      return;
    }
    const easedValue = av + (bv - av) * eased;
    out[key] = easedValue;
  });
  return out;
}

export function animatedPropsAt(graphic: Graphic, time: number): Record<string, AnimProps> {
  const map: Record<string, AnimProps> = {};
  graphic.animations.forEach((t) => {
    const sampled = sampleTrack(t, time);
    if (sampled) map[t.elementId] = { ...(map[t.elementId] ?? {}), ...sampled };
  });
  return map;
}

export function graphicDuration(graphic: Graphic): number {
  const last = graphic.animations.reduce((max, t) => Math.max(max, ...t.keyframes.map((k) => k.time), 0), 0);
  return Math.max(graphic.duration || 0, last, 1);
}

export interface PresetDefinition {
  id: string;
  name: string;
  description: string;
  group: 'Reveal' | 'Energy' | 'Editorial' | 'Data' | 'Event';
  duration: number;
  build: (el: SceneElement) => AnimationTrack;
}

export type LoopKind = NonNullable<SceneElement['loop']>['kind'];

export interface LoopPresetDefinition {
  id: LoopKind;
  name: string;
  description: string;
  duration: number;
}

/** All-time loops: applied as continuous CSS animation, independent of the timeline. */
export const LOOP_PRESETS: LoopPresetDefinition[] = [
  { id: 'pulse', name: 'Pulse', description: 'Soft scale heartbeat that keeps the layer alive.', duration: 2.4 },
  { id: 'fade', name: 'Fade', description: 'Soft opacity pulse for ghosted layers and side repeats.', duration: 3 },
  { id: 'cinematic', name: 'Cinematic', description: 'Slow push with a gentle brightness breathe for hero layers.', duration: 6 },
  { id: 'float', name: 'Float', description: 'Gentle vertical hover, useful for badges and crests.', duration: 3.6 },
  { id: 'breathe', name: 'Breathe', description: 'Scale and brightness breathing for glowing panels.', duration: 3.2 },
  { id: 'rotate', name: 'Rotate', description: 'Continuous linear rotation for rings and loaders.', duration: 8 },
  { id: 'swing', name: 'Swing', description: 'Subtle side-to-side tilt for tags and labels.', duration: 3 },
  { id: 'drift', name: 'Drift', description: 'Slow orbiting drift for background shapes.', duration: 5 },
  { id: 'shimmer', name: 'Shimmer', description: 'Brightness sweep across the layer, like a light pass.', duration: 2.8 },
  { id: 'scan', name: 'Scan', description: 'Small horizontal sweep for rails and ticker accents.', duration: 3.4 },
];

const preset = (
  id: string,
  name: string,
  description: string,
  group: PresetDefinition['group'],
  duration: number,
  build: (el: SceneElement) => AnimationTrack,
): PresetDefinition => ({ id, name, description, group, duration, build });

export const ANIMATION_PRESETS: PresetDefinition[] = [
  preset('broadcast-reveal', 'Broadcast slide', 'The workhorse lower-third reveal: a clipped horizontal wipe with a short settle.', 'Reveal', 0.8, (el) =>
    track(el, 'Broadcast slide', [
      kf(0, { x: el.x - 180, y: el.y, opacity: 0, scale: 1, w: el.w }, 'none'),
      kf(0.08, { x: el.x - 180, y: el.y, opacity: 1, scale: 1, w: el.w }, 'none'),
      kf(0.75, { x: el.x, y: el.y, opacity: 1, scale: 1, w: el.w }, 'power4.out'),
    ]),
  ),
  preset('cinematic-reveal', 'Cinematic reveal', 'A slow push from depth with a restrained blur burn-off.', 'Reveal', 1.1, (el) =>
    track(el, 'Cinematic reveal', [
      kf(0, { x: el.x, y: el.y + 26, opacity: 0, scale: 1.08, blur: 14 }, 'none'),
      kf(0.95, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.inOut'),
    ]),
  ),
  preset('mask-wipe', 'Mask wipe', 'Width-led reveal that behaves like a clean broadcast key.', 'Reveal', 0.7, (el) =>
    track(el, 'Mask wipe', [
      kf(0, { x: el.x, y: el.y, w: 0, opacity: 0 }, 'none'),
      kf(0.65, { x: el.x, y: el.y, w: el.w, opacity: 1 }, 'power4.out'),
    ]),
  ),
  preset('staggered-entrance', 'Staggered entrance', 'A layered rise with a slight lateral drift for grouped content.', 'Reveal', 0.9, (el) =>
    track(el, 'Staggered entrance', [
      kf(0, { x: el.x - 36, y: el.y + 70, opacity: 0, scale: 0.96 }, 'none'),
      kf(0.72, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power3.out'),
    ]),
  ),
  preset('scale-pop', 'Scale pop', 'A confident overshoot for score bugs and badges.', 'Energy', 0.6, (el) =>
    track(el, 'Scale pop', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.35 }, 'none'),
      kf(0.42, { x: el.x, y: el.y, opacity: 1, scale: 1.12 }, 'power2.out'),
      kf(0.58, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('rotate-3d', '3D-style rotation', 'A perspective flip rendered with scale and rotation for flat broadcast DOM.', 'Energy', 0.8, (el) =>
    track(el, '3D rotation', [
      kf(0, { x: el.x, y: el.y, opacity: 0, rotation: -28, scale: 0.72 }, 'none'),
      kf(0.72, { x: el.x, y: el.y, opacity: 1, rotation: 0, scale: 1 }, 'back.out(1.7)'),
    ]),
  ),
  preset('light-sweep', 'Light sweep', 'A luminous cross-frame sweep paired with a short settle.', 'Energy', 1, (el) =>
    track(el, 'Light sweep', [
      kf(0, { x: el.x - 240, y: el.y, opacity: 0, scale: 1 }, 'none'),
      kf(0.35, { x: el.x + 10, y: el.y, opacity: 1, scale: 1 }, 'power3.out'),
      kf(0.9, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('neon-glow', 'Neon glow', 'A pulse-in for electric identities: scale, shadow and a fast settle.', 'Energy', 0.75, (el) =>
    track(el, 'Neon glow', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.9, blur: 8 }, 'none'),
      kf(0.25, { x: el.x, y: el.y, opacity: 1, scale: 1.04, blur: 0 }, 'none'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('spring-rise', 'Spring rise', 'A soft elastic entrance that lands without wobbling off-grid.', 'Reveal', 1, (el) =>
    track(el, 'Spring rise', [
      kf(0, { x: el.x, y: el.y + 90, opacity: 0, scale: 0.94 }, 'none'),
      kf(0.9, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'elastic.out(1,0.5)'),
    ]),
  ),
  preset('score-count-up', 'Score count-up', 'A data-native reveal for numerals and totals.', 'Data', 0.8, (el) =>
    track(el, 'Score count-up', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 1.18, blur: 6 }, 'none'),
      kf(0.25, { x: el.x, y: el.y, opacity: 1, scale: 0.98, blur: 0 }, 'none'),
      kf(0.65, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('player-intro', 'Player introduction', 'Portrait push, name rise and a late stat settle.', 'Editorial', 1.3, (el) =>
    track(el, 'Player introduction', [
      kf(0, { x: el.x, y: el.y + 40, opacity: 0, scale: 0.97, blur: 10 }, 'none'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power3.out'),
      kf(1.1, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('six-explosion', 'Explosive six', 'Radial scale burst with a sharp snap back to the score.', 'Event', 1.2, (el) =>
    track(el, 'Explosive six', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 2.4, rotation: -6, blur: 18 }, 'none'),
      kf(0.18, { x: el.x, y: el.y, opacity: 1, scale: 0.92, rotation: 2, blur: 0 }, 'none'),
      kf(0.32, { x: el.x, y: el.y, opacity: 1, scale: 1.04, rotation: 0 }, 'power2.out'),
      kf(0.46, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('wicket-drama', 'Dramatic wicket', 'A hard drop from above with a controlled shatter settle.', 'Event', 1.1, (el) =>
    track(el, 'Dramatic wicket', [
      kf(0, { x: el.x, y: el.y - 180, opacity: 0, scale: 1.6, rotation: 3 }, 'none'),
      kf(0.22, { x: el.x, y: el.y + 16, opacity: 1, scale: 0.96, rotation: 0 }, 'none'),
      kf(0.36, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power4.out'),
    ]),
  ),
  preset('stadium-reveal', 'Stadium reveal', 'Hazard-block wipe with a compressed horizontal acceleration.', 'Event', 0.9, (el) =>
    track(el, 'Stadium reveal', [
      kf(0, { x: el.x - 260, y: el.y, opacity: 0, w: 0 }, 'none'),
      kf(0.18, { x: el.x - 120, y: el.y, opacity: 1, w: el.w * 0.35 }, 'none'),
      kf(0.62, { x: el.x, y: el.y, opacity: 1, w: el.w }, 'power4.out'),
    ]),
  ),
  preset('rise-fade', 'Rise & fade', 'A quiet upward fade for secondary copy and captions.', 'Reveal', 0.8, (el) =>
    track(el, 'Rise & fade', [
      kf(0, { x: el.x, y: el.y + 28, opacity: 0, blur: 4 }, 'none'),
      kf(0.7, { x: el.x, y: el.y, opacity: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('slide-right', 'Slide from right', 'A clean right-to-left entrance for side panels.', 'Reveal', 0.85, (el) =>
    track(el, 'Slide from right', [
      kf(0, { x: el.x + 220, y: el.y, opacity: 0 }, 'none'),
      kf(0.75, { x: el.x, y: el.y, opacity: 1 }, 'power4.out'),
    ]),
  ),
  preset('wipe-down', 'Wipe down', 'A vertical height-led reveal for full-width bands.', 'Reveal', 0.8, (el) =>
    track(el, 'Wipe down', [
      kf(0, { x: el.x, y: el.y, h: 0, opacity: 0 }, 'none'),
      kf(0.7, { x: el.x, y: el.y, h: el.h, opacity: 1 }, 'power3.out'),
    ]),
  ),
  preset('blur-pop', 'Blur pop', 'A fast soft-focus snap that lands with a slight overshoot.', 'Energy', 0.7, (el) =>
    track(el, 'Blur pop', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.88, blur: 18 }, 'none'),
      kf(0.28, { x: el.x, y: el.y, opacity: 1, scale: 1.06, blur: 0 }, 'none'),
      kf(0.5, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('spin-pop', 'Spin pop', 'A compact spin-and-scale entrance for badges and icons.', 'Energy', 0.75, (el) =>
    track(el, 'Spin pop', [
      kf(0, { x: el.x, y: el.y, opacity: 0, rotation: -140, scale: 0.4 }, 'none'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, rotation: 8, scale: 1.05 }, 'power3.out'),
      kf(0.7, { x: el.x, y: el.y, opacity: 1, rotation: 0, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('pulse-in', 'Pulse in', 'Two quick glow pulses before the layer settles.', 'Energy', 0.9, (el) =>
    track(el, 'Pulse in', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.92, blur: 10 }, 'none'),
      kf(0.22, { x: el.x, y: el.y, opacity: 1, scale: 1.05, blur: 0 }, 'none'),
      kf(0.4, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1.03, blur: 0 }, 'none'),
      kf(0.7, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('vertical-drop', 'Vertical drop', 'A high drop with a hard stop for event graphics.', 'Event', 0.9, (el) =>
    track(el, 'Vertical drop', [
      kf(0, { x: el.x, y: el.y - 220, opacity: 0, scale: 1.05 }, 'none'),
      kf(0.22, { x: el.x, y: el.y + 12, opacity: 1, scale: 1 }, 'none'),
      kf(0.34, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power4.out'),
    ]),
  ),
  preset('crash-zoom', 'Crash zoom', 'A huge push that crashes into frame and locks.', 'Event', 0.85, (el) =>
    track(el, 'Crash zoom', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 2.6, blur: 22 }, 'none'),
      kf(0.18, { x: el.x, y: el.y, opacity: 1, scale: 0.96, blur: 0 }, 'none'),
      kf(0.4, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power4.out'),
    ]),
  ),
  preset('ticker-push', 'Ticker push', 'A lateral push that feels like a ticker strip arriving.', 'Editorial', 0.8, (el) =>
    track(el, 'Ticker push', [
      kf(0, { x: el.x - 90, y: el.y, opacity: 0, w: el.w * 0.6 }, 'none'),
      kf(0.65, { x: el.x, y: el.y, opacity: 1, w: el.w }, 'power3.out'),
    ]),
  ),
  preset('stat-flip', 'Stat flip', 'A numeric flip built from rotation and scale.', 'Data', 0.8, (el) =>
    track(el, 'Stat flip', [
      kf(0, { x: el.x, y: el.y, opacity: 0, rotation: 12, scale: 0.7 }, 'none'),
      kf(0.35, { x: el.x, y: el.y, opacity: 1, rotation: -3, scale: 1.03 }, 'power2.out'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, rotation: 0, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('diagonal-reveal', 'Diagonal reveal', 'A diagonal slide with a short rotational settle.', 'Reveal', 0.85, (el) =>
    track(el, 'Diagonal reveal', [
      kf(0, { x: el.x - 120, y: el.y + 40, opacity: 0, rotation: -2 }, 'none'),
      kf(0.55, { x: el.x + 6, y: el.y - 2, opacity: 1, rotation: 0.4 }, 'power4.out'),
      kf(0.85, { x: el.x, y: el.y, opacity: 1, rotation: 0 }, 'power2.out'),
    ]),
  ),
  preset('curtain-reveal', 'Curtain reveal', 'Falls in from above with a soft blur burn-off.', 'Reveal', 0.9, (el) =>
    track(el, 'Curtain reveal', [
      kf(0, { x: el.x, y: el.y - 90, opacity: 0, scale: 0.98, blur: 12 }, 'none'),
      kf(0.7, { x: el.x, y: el.y + 6, opacity: 1, scale: 1, blur: 0 }, 'power3.out'),
      kf(0.9, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('zoom-soft', 'Soft zoom', 'A restrained push from depth for panels and cards.', 'Reveal', 0.8, (el) =>
    track(el, 'Soft zoom', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.9, blur: 6 }, 'none'),
      kf(0.8, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('snap-in', 'Snap in', 'Fast lateral snap with a small overshoot.', 'Energy', 0.55, (el) =>
    track(el, 'Snap in', [
      kf(0, { x: el.x - 70, y: el.y, opacity: 0, scale: 0.96 }, 'none'),
      kf(0.35, { x: el.x + 10, y: el.y, opacity: 1, scale: 1.02 }, 'power3.out'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('bounce-land', 'Bounce land', 'Playful drop with a soft bounce landing.', 'Energy', 0.9, (el) =>
    track(el, 'Bounce land', [
      kf(0, { x: el.x, y: el.y - 120, opacity: 0, scale: 1.02 }, 'none'),
      kf(0.62, { x: el.x, y: el.y + 8, opacity: 1, scale: 0.99 }, 'power2.out'),
      kf(0.9, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'back.out(1.7)'),
    ]),
  ),
  preset('whip-in', 'Whip in', 'Fast horizontal whip that settles hard on the grid.', 'Energy', 0.6, (el) =>
    track(el, 'Whip in', [
      kf(0, { x: el.x - 200, y: el.y, opacity: 0, blur: 10 }, 'none'),
      kf(0.4, { x: el.x + 12, y: el.y, opacity: 1, blur: 0 }, 'power4.out'),
      kf(0.6, { x: el.x, y: el.y, opacity: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('soft-focus', 'Soft focus', 'Blur-to-sharp reveal for portraits and headlines.', 'Editorial', 1, (el) =>
    track(el, 'Soft focus', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 1.03, blur: 18 }, 'none'),
      kf(0.6, { x: el.x, y: el.y, opacity: 1, scale: 1.01, blur: 2 }, 'power2.out'),
      kf(1, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('press-in', 'Press in', 'A subtle scale press that feels printed.', 'Editorial', 0.65, (el) =>
    track(el, 'Press in', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 1.12 }, 'none'),
      kf(0.45, { x: el.x, y: el.y, opacity: 1, scale: 0.99 }, 'power3.out'),
      kf(0.65, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('count-flash', 'Count flash', 'Quick numeric pop for changing values and totals.', 'Data', 0.45, (el) =>
    track(el, 'Count flash', [
      kf(0, { x: el.x, y: el.y, opacity: 0.4, scale: 1.16 }, 'none'),
      kf(0.2, { x: el.x, y: el.y, opacity: 1, scale: 0.98 }, 'power2.out'),
      kf(0.45, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('ticker-nudge', 'Ticker nudge', 'Short horizontal nudge for stat strips and tickers.', 'Data', 0.5, (el) =>
    track(el, 'Ticker nudge', [
      kf(0, { x: el.x - 26, y: el.y, opacity: 0 }, 'none'),
      kf(0.3, { x: el.x + 4, y: el.y, opacity: 1 }, 'power3.out'),
      kf(0.5, { x: el.x, y: el.y, opacity: 1 }, 'power2.out'),
    ]),
  ),
  preset('stamp-down', 'Stamp down', 'Hard stamp from above for wickets and milestones.', 'Event', 0.55, (el) =>
    track(el, 'Stamp down', [
      kf(0, { x: el.x, y: el.y - 140, opacity: 0, scale: 1.35, rotation: -4 }, 'none'),
      kf(0.3, { x: el.x, y: el.y + 10, opacity: 1, scale: 0.97, rotation: 1 }, 'power4.out'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1, rotation: 0 }, 'power2.out'),
    ]),
  ),
  preset('double-beat', 'Double beat', 'Two quick pulses before the layer settles.', 'Event', 0.8, (el) =>
    track(el, 'Double beat', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 1 }, 'none'),
      kf(0.15, { x: el.x, y: el.y, opacity: 1, scale: 1.12 }, 'power2.out'),
      kf(0.35, { x: el.x, y: el.y, opacity: 1, scale: 0.96 }, 'none'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1.06 }, 'none'),
      kf(0.8, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('event-strip', 'Event strip', 'A clean fade-and-settle for full-width strips and bands.', 'Reveal', 0.55, (el) =>
    track(el, 'Event strip', [
      kf(0, { x: el.x, y: el.y + 14, opacity: 0, scale: 0.985 }, 'none'),
      kf(0.55, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power3.out'),
    ]),
  ),
  preset('clean-in', 'Clean in', 'A simple fade with a barely-there scale settle. No blur, no slide.', 'Reveal', 0.45, (el) =>
    track(el, 'Clean in', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.99 }, 'none'),
      kf(0.45, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.out'),
    ]),
  ),
  preset('ghost-in', 'Ghost in', 'Soft blur-to-sharp fade for echo layers and side repeats.', 'Reveal', 0.7, (el) =>
    track(el, 'Ghost in', [
      kf(0, { x: el.x, y: el.y, opacity: 0, scale: 0.97, blur: 10 }, 'none'),
      kf(0.7, { x: el.x, y: el.y, opacity: 1, scale: 1, blur: 0 }, 'power2.out'),
    ]),
  ),
  preset('particle-splash', 'Particle splash', 'Blue and white confetti burst from the selected layer.', 'Event', 1.2, (el) =>
    track(el, 'Particle splash', [
      kf(0, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'none'),
    ]),
  ),
];

export const presetById = (id: string) => ANIMATION_PRESETS.find((p) => p.id === id);

export function defaultExit(el: SceneElement, duration: number, at = 3.6): AnimationTrack {
  return track(el, 'Exit', [
    kf(at, { x: el.x, y: el.y, opacity: 1, scale: 1 }, 'power2.in'),
    kf(at + 0.4, { x: el.x, y: el.y - 60, opacity: 0, scale: 0.98 }, 'power2.in'),
  ]);
}
