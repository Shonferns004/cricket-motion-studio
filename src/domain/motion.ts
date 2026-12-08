import type { AnimationTrack, Graphic, GraphicBehavior, GraphicKey, SceneElement } from './types';
import { kf, track, uid } from './scene';

const EVENT_KEYS = new Set<GraphicKey>(['event-four', 'event-six', 'event-wicket', 'event-milestone']);
const PERSISTENT = new Set<GraphicKey>(['scoreboard', 'compact-scoreboard', 'batting-summary', 'bowling-summary']);

export function graphicBehavior(graphic: Pick<Graphic, 'behavior' | 'key'>): GraphicBehavior {
  if (graphic.behavior) return graphic.behavior;
  return PERSISTENT.has(graphic.key as GraphicKey) ? 'persistent' : 'one-shot';
}

export function applyPersistentBehavior(graphic: Graphic): Graphic {
  const duration = Math.max(0.2, graphic.duration);
  const animations = graphic.animations
    .map((entry) => {
      const ordered = [...entry.keyframes].sort((a, b) => a.time - b.time);
      // Find the last frame where the element is still visible. Anything after
      // it is an exit (fade, slide-away, etc.) and must not hide a constant
      // graphic when the timeline reaches the end.
      let holdIndex = -1;
      for (let i = ordered.length - 1; i >= 0; i -= 1) {
        if ((ordered[i].props.opacity ?? 1) > 0.001) {
          holdIndex = i;
          break;
        }
      }
      const keyframes = ordered.filter((frame, index) => index <= holdIndex);
      const last = keyframes[keyframes.length - 1];
      if (last && last.time < duration - 0.001) {
        keyframes.push({
          ...last,
          id: uid('kf'),
          time: duration,
          easing: 'none',
          props: { ...last.props, opacity: last.props.opacity ?? 1, blur: 0 },
        });
      }
      return {
        ...entry,
        name: entry.name.replace(/\s*·?\s*in\/out\s*$/i, ''),
        keyframes,
      };
    })
    .filter((entry) => entry.keyframes.length > 0);
  return { ...graphic, behavior: 'persistent', animations };
}

export function applyOneShotOutro(graphic: Graphic): Graphic {
  const duration = Math.max(0.2, graphic.duration);
  const defaultOutStart = Math.max(0.05, duration - Math.min(0.5, duration * 0.4));
  const findElement = (id: string): SceneElement | undefined => {
    const walk = (elements: SceneElement[]): SceneElement | undefined => {
      for (const element of elements) {
        if (element.id === id) return element;
        const child = element.children ? walk(element.children) : undefined;
        if (child) return child;
      }
      return undefined;
    };
    return walk(graphic.elements);
  };
  const next = graphic.animations.map((entry) => {
    const element = findElement(entry.elementId);
    if (!element) return entry;
    const ordered = [...entry.keyframes].sort((a, b) => a.time - b.time);
    const last = ordered[ordered.length - 1];
    const previous = ordered[ordered.length - 2];
    const hasExit = Boolean(last && previous && last.time > 0.2 && last.props.opacity === 0);
    let keyframes;
    if (last && previous && hasExit) {
      // Keep a hand-authored exit, only retime it to the new duration.
      const exitLength = Math.max(0.12, last.time - previous.time);
      const exitStart = Math.max(0.05, duration - exitLength);
      keyframes = [
        ...ordered.filter((frame) => frame.id !== last.id && frame.id !== previous.id && frame.time < exitStart - 0.01),
        { ...previous, time: exitStart },
        { ...last, time: duration },
      ];
    } else {
      const base = baseProps(element);
      keyframes = [
        ...ordered.filter((frame) => frame.time < defaultOutStart - 0.01),
        kf(defaultOutStart, base, 'none'),
        kf(duration, { ...base, y: element.y - 34, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
      ];
    }
    return {
      ...entry,
      name: entry.name.includes('in/out') ? entry.name : `${entry.name} · in/out`,
      keyframes: keyframes.sort((a, b) => a.time - b.time),
    };
  });
  const covered = new Set(next.map((entry) => entry.elementId));
  graphic.elements.forEach((element) => {
    if (!element.visible || covered.has(element.id)) return;
    const base = baseProps(element);
    next.push({
      id: uid('track'),
      elementId: element.id,
      name: `Out · ${element.name}`,
      keyframes: [kf(0, base, 'none'), kf(defaultOutStart, base, 'none'), kf(duration, { ...base, y: element.y - 34, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in')],
    });
  });
  return { ...graphic, behavior: 'one-shot', animations: next };
}

/**
 * A persistent graphic holds at the first exit frame, ignoring the exit itself.
 * A one-shot graphic plays the full timeline once and ends hidden.
 */
export function playbackDuration(graphic: Graphic): number {
  const lastKey = graphic.animations.reduce(
    (max, entry) => Math.max(max, ...entry.keyframes.map((frame) => frame.time), 0),
    0,
  );
  const full = Math.max(graphic.duration || 0, lastKey, 0.2);
  if (graphicBehavior(graphic) !== 'persistent') return full;
  const exitStarts = graphic.animations.flatMap((entry) => {
    const ordered = [...entry.keyframes].sort((a, b) => a.time - b.time);
    const last = ordered[ordered.length - 1];
    if (!last || ordered.length < 2 || last.time <= 0.2 || last.props.opacity !== 0) return [];
    const previous = ordered[ordered.length - 2];
    return [previous ? previous.time : Math.max(0.2, last.time - 0.45)];
  });
  return exitStarts.length ? Math.max(0.2, Math.min(...exitStarts)) : full;
}

function baseProps(el: SceneElement) {
  return {
    x: el.x,
    y: el.y,
    w: el.w,
    h: el.h,
    rotation: el.rotation,
    opacity: el.opacity,
    scale: 1,
  };
}

function isTitle(el: SceneElement) {
  return /title|headline|name|score|value/i.test(el.name) || el.role === 'title' || el.role === 'score';
}

function isPanel(el: SceneElement) {
  return /panel|backdrop|background|plate|field/i.test(el.name) || el.role === 'panel' || el.role === 'background';
}

function isRule(el: SceneElement) {
  return /line|rule|divider|bar|accent/i.test(el.name) || el.role === 'line' || el.role === 'accent';
}

function isImage(el: SceneElement) {
  return el.type === 'image' || /logo|crest|portrait/i.test(el.name);
}

function entranceTrack(el: SceneElement, index: number, key: GraphicKey): AnimationTrack {
  const title = isTitle(el);
  const panel = isPanel(el);
  const rule = isRule(el);
  const image = isImage(el);
  const delay = panel ? 0 : rule ? 0.1 + index * 0.035 : title ? 0.16 + index * 0.04 : 0.12 + index * 0.045;
  if (key.startsWith('event-') && title) {
    const isSix = key === 'event-six';
    const isWicket = key === 'event-wicket';
    return track(el, `Reference reveal · ${el.name}`, [
      kf(0, { ...baseProps(el), opacity: 0, scale: isSix ? 2.4 : isWicket ? 1.28 : 0.72, blur: isSix ? 26 : 10, y: el.y + (isWicket ? -120 : 30) }, 'none'),
      kf(isSix ? 0.14 : 0.24, { ...baseProps(el), opacity: 1, scale: isSix ? 1.06 : 0.98, blur: 0 }, 'none'),
      kf(isSix ? 0.3 : 0.42, { ...baseProps(el), opacity: 1, scale: 1 }, 'power3.out'),
    ]);
  }
  if (image) {
    return track(el, `Image reveal · ${el.name}`, [
      kf(0, { ...baseProps(el), opacity: 0, scale: 0.78, rotation: el.rotation - 3 }, 'none'),
      kf(delay + 0.12, { ...baseProps(el), opacity: 1, scale: 1.04, rotation: el.rotation }, 'power2.out'),
      kf(delay + 0.24, { ...baseProps(el), opacity: 1, scale: 1 }, 'power2.out'),
    ]);
  }
  if (rule) {
    return track(el, `Wipe · ${el.name}`, [
      kf(0, { ...baseProps(el), opacity: 0, w: Math.max(2, el.w * 0.04) }, 'none'),
      kf(delay + 0.42, { ...baseProps(el), opacity: 1, w: el.w }, 'power4.out'),
    ]);
  }
  if (panel) {
    return track(el, `Panel reveal · ${el.name}`, [
      kf(0, { ...baseProps(el), opacity: 0, x: el.x - 36, scale: 0.985 }, 'none'),
      kf(delay + 0.52, { ...baseProps(el), opacity: 1, x: el.x, scale: 1 }, 'power3.out'),
    ]);
  }
  if (title) {
    return track(el, `Type reveal · ${el.name}`, [
      kf(0, { ...baseProps(el), opacity: 0, y: el.y + 28, scale: 0.96, blur: 6 }, 'none'),
      kf(delay + 0.5, { ...baseProps(el), opacity: 1, y: el.y, scale: 1, blur: 0 }, 'power4.out'),
    ]);
  }
  return track(el, `Reveal · ${el.name}`, [
    kf(0, { ...baseProps(el), opacity: 0, y: el.y + 18, scale: 0.98 }, 'none'),
    kf(delay + 0.46, { ...baseProps(el), opacity: 1, y: el.y, scale: 1 }, 'power3.out'),
  ]);
}

function appendOutro(tracks: AnimationTrack[], elements: SceneElement[], duration: number): AnimationTrack[] {
  const outStart = Math.max(0.7, duration - 0.55);
  const next = tracks.map((entry) => {
    const el = elements.find((e) => e.id === entry.elementId);
    if (!el) return entry;
    const base = baseProps(el);
    return {
      ...entry,
      name: entry.name.includes('in/out') ? entry.name : `${entry.name} · in/out`,
      keyframes: [
        ...entry.keyframes.filter((frame) => frame.time < outStart - 0.01),
        kf(outStart, base, 'none'),
        kf(duration, { ...base, y: el.y - 34, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
      ].sort((a, b) => a.time - b.time),
    };
  });
  const covered = new Set(next.map((entry) => entry.elementId));
  elements.forEach((el) => {
    if (!el.visible || covered.has(el.id)) return;
    const base = baseProps(el);
    next.push({
      id: uid('track'),
      elementId: el.id,
      name: `Out · ${el.name}`,
      keyframes: [kf(0, base, 'none'), kf(outStart, base, 'none'), kf(duration, { ...base, y: el.y - 34, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in')],
    });
  });
  return next;
}

/**
 * Generate one-shot broadcast motion for a reconstructed graphic. This is used
 * when a reference cannot supply captured motion: the plan's structure and roles
 * decide the choreography, and every keyframe remains editable in Animation Studio.
 */
export function generateGraphicMotion(graphic: Graphic, opts: { autoOut?: boolean } = {}): Graphic {
  const key = graphic.key as GraphicKey;
  const tracks: AnimationTrack[] = [];
  graphic.elements.forEach((el, index) => {
    if (!el.visible) return;
    tracks.push(entranceTrack(el, index, key));
  });
  const autoOut = opts.autoOut ?? !PERSISTENT.has(key);
  return {
    ...graphic,
    behavior: autoOut ? 'one-shot' : 'persistent',
    animations: autoOut ? appendOutro(tracks, graphic.elements, graphic.duration) : tracks,
  };
}

export function ensureGraphicMotion(graphic: Graphic): Graphic {
  const elementIds = new Set(graphic.elements.map((el) => el.id));
  const valid = graphic.animations.filter((entry) => elementIds.has(entry.elementId));
  const missing = graphic.elements.filter((el) => el.visible && !valid.some((entry) => entry.elementId === el.id));
  if (!missing.length && valid.length === graphic.animations.length) return graphic;
  return generateGraphicMotion({ ...graphic, animations: valid });
}

export function motionSummary(graphic: Graphic) {
  const tracks = graphic.animations.length;
  const frames = graphic.animations.reduce((n, entry) => n + entry.keyframes.length, 0);
  const hasOut = graphic.animations.some((entry) => entry.keyframes.some((frame) => frame.props.opacity === 0 && frame.time > 0.6));
  return { tracks, frames, hasOut };
}
