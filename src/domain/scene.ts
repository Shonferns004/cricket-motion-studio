import type {
  AnimationTrack,
  EasingName,
  ElementStyle,
  GradientStop,
  Keyframe,
  Paint,
  SceneElement,
  Theme,
} from './types';

let counter = 0;
let prefix = 'el';

export function beginGraphic(key: string) {
  counter = 0;
  prefix = key.replace(/[^a-z0-9]+/gi, '-');
}

export function uid(label = ''): string {
  counter += 1;
  return `${prefix}-${label ? `${label}-` : ''}${counter}`;
}

export const solid = (color: string): Paint => ({ type: 'solid', color });

export const linear = (angle: number, ...stops: Array<[string, number]>): Paint => ({
  type: 'linear',
  angle,
  stops: stops.map(([color, position], i) => ({ id: `stop-${i}`, color, position })),
});

export const radial = (...stops: Array<[string, number]>): Paint => ({
  type: 'radial',
  stops: stops.map(([color, position], i) => ({ id: `stop-${i}`, color, position })),
});

export const stop = (color: string, position: number): GradientStop => ({
  id: uid('stop'),
  color,
  position,
});

export const px = (n: number) => Math.round(n * 100) / 100;

interface ElementOptions {
  fill?: Paint;
  color?: string;
  opacity?: number;
  rotation?: number;
  visible?: boolean;
  locked?: boolean;
  role?: string;
  style?: ElementStyle;
  bind?: string;
  src?: string;
  text?: string;
  pathData?: string;
  points?: string;
  clipPath?: string;
  name?: string;
  children?: SceneElement[];
  loop?: SceneElement['loop'];
  zIndex?: number;
  anchorX?: number;
  anchorY?: number;
  skewX?: number;
  skewY?: number;
  scaleX?: number;
  scaleY?: number;
  group?: SceneElement['group'];
  /** When false, live team-colour remapping leaves this layer fixed. */
  dynamicColor?: boolean;
}

export function base(
  type: SceneElement['type'],
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: ElementOptions = {},
): SceneElement {
  return {
    id: uid(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 26)),
    name,
    type,
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(h),
    rotation: opts.rotation ?? 0,
    opacity: opts.opacity ?? 1,
    visible: opts.visible ?? true,
    locked: opts.locked ?? false,
    role: opts.role,
    bind: opts.bind,
    src: opts.src,
    text: opts.text,
    pathData: opts.pathData,
    points: opts.points,
    loop: opts.loop,
    zIndex: opts.zIndex,
    anchorX: opts.anchorX,
    anchorY: opts.anchorY,
    skewX: opts.skewX,
    skewY: opts.skewY,
    scaleX: opts.scaleX,
    scaleY: opts.scaleY,
    group: opts.group,
    dynamicColor: opts.dynamicColor,
    style: {
      ...(opts.fill ? { fill: opts.fill } : {}),
      ...(opts.color ? { color: opts.color } : {}),
      ...(opts.clipPath ? { clipPath: opts.clipPath } : {}),
      ...(opts.style ?? {}),
    },
    children: opts.children,
  };
}

export function rect(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: Paint = solid('#ffffff'),
  opts: ElementOptions = {},
): SceneElement {
  return base('rect', name, x, y, w, h, { ...opts, fill });
}

export function circle(
  name: string,
  x: number,
  y: number,
  size: number,
  fill: Paint = solid('#ffffff'),
  opts: ElementOptions = {},
): SceneElement {
  return base('circle', name, x, y, size, size, { ...opts, fill });
}

export function ellipse(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: Paint = solid('#ffffff'),
  opts: ElementOptions = {},
): SceneElement {
  return base('ellipse', name, x, y, w, h, { ...opts, fill });
}

export function triangle(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: Paint = solid('#ffffff'),
  opts: ElementOptions = {},
): SceneElement {
  return base('triangle', name, x, y, w, h, {
    ...opts,
    fill,
    clipPath: opts.clipPath ?? 'polygon(50% 0, 100% 100%, 0 100%)',
  });
}

export function polygon(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: Paint = solid('#ffffff'),
  opts: ElementOptions & { points?: string } = {},
): SceneElement {
  return base('polygon', name, x, y, w, h, {
    ...opts,
    fill,
    points: opts.points,
    clipPath: opts.clipPath ?? 'polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%)',
  });
}

export function text(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  content: string,
  opts: ElementOptions & {
    size?: number;
    family?: string;
    weight?: number;
    align?: 'left' | 'center' | 'right';
    letterSpacing?: number;
    lineHeight?: number;
    uppercase?: boolean;
    italic?: boolean;
    textShadow?: string;
  } = {},
): SceneElement {
  return base('text', name, x, y, w, h, {
    ...opts,
    text: content,
    style: {
      fontFamily: opts.family,
      fontSize: opts.size ?? 24,
      fontWeight: opts.weight ?? 500,
      color: opts.color ?? '#ffffff',
      textAlign: opts.align ?? 'left',
      letterSpacing: opts.letterSpacing ?? 0,
      lineHeight: opts.lineHeight ?? 1.08,
      textTransform: opts.uppercase === false ? 'none' : (opts.uppercase ?? true) ? 'uppercase' : 'none',
      fontStyle: opts.italic ? 'italic' : 'normal',
      textShadow: opts.textShadow,
      ...(opts.style ?? {}),
    },
  });
}

export function image(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  src: string,
  opts: ElementOptions = {},
): SceneElement {
  return base('image', name, x, y, w, h, { ...opts, src, style: { ...(opts.style ?? {}) } });
}

export function line(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  opts: ElementOptions = {},
): SceneElement {
  return base('rect', name, x, y, w, h, {
    ...opts,
    fill: solid(color),
    style: { ...(opts.style ?? {}) },
  });
}

export function path(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  pathData: string,
  opts: ElementOptions = {},
): SceneElement {
  return base('path', name, x, y, w, h, {
    ...opts,
    pathData,
    fill: opts.fill,
    style: { ...(opts.style ?? {}) },
  });
}

export function group(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  children: SceneElement[],
  opts: ElementOptions = {},
): SceneElement {
  return base('group', name, x, y, w, h, { ...opts, children });
}

export function kf(time: number, props: Keyframe['props'], easing: EasingName = 'power3.out'): Keyframe {
  return { id: uid('kf'), time: +time.toFixed(3), easing, props };
}

export function track(element: SceneElement, name: string, keyframes: Keyframe[]): AnimationTrack {
  return { id: uid('track'), elementId: element.id, name, keyframes };
}

interface EntranceOptions {
  delay?: number;
  duration?: number;
  dx?: number;
  dy?: number;
  scale?: number;
  opacity?: number;
  easing?: EasingName;
  blur?: number;
}

export function entrance(element: SceneElement, opts: EntranceOptions = {}): AnimationTrack {
  const {
    delay = 0,
    duration = 0.72,
    dx = 0,
    dy = 0,
    scale = 1,
    easing = 'power4.out',
    blur = 0,
  } = opts;
  const start = {
    x: element.x + dx,
    y: element.y + dy,
    opacity: 0,
    scale,
    rotation: 0,
    ...(blur ? { blur } : {}),
  };
  const end = {
    x: element.x,
    y: element.y,
    opacity: 1,
    scale: 1,
    rotation: 0,
    ...(blur ? { blur: 0 } : {}),
  };
  const frames: Keyframe[] = [kf(0, start, 'none')];
  if (delay > 0) frames.push(kf(delay, start, 'none'));
  frames.push(kf(delay + duration, end, easing));
  return track(element, `Reveal · ${element.name}`, frames);
}

export function exitTrack(element: SceneElement, at: number, duration = 0.45, dx = 0, dy = 0): AnimationTrack {
  return track(element, `Exit · ${element.name}`, [
    kf(at, { x: element.x, y: element.y, opacity: 1, scale: 1 }, 'power2.in'),
    kf(at + duration, { x: element.x + dx, y: element.y + dy, opacity: 0, scale: 0.98 }, 'power2.in'),
  ]);
}

export const fontOf = (theme: Theme, kind: 'display' | 'body' | 'numeric') => theme.fonts[kind];

export function rgba(hex: string, alpha: number): string {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const h = hex.replace('#', '');
  const expanded = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(expanded, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function themeGradient(theme: Theme, angle = 120): Paint {
  return linear(angle, [theme.palette.bgAlt, 0], [rgba(theme.palette.accent, 0.95), 0.32], [theme.palette.bgAlt, 1]);
}
