import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import type {
  AnimationTrack,
  EasingName,
  ElementStyle,
  Graphic,
  GraphicBehavior,
  Keyframe,
  SceneElement,
  Theme,
  ThemeFonts,
} from '@/domain/types';
import { ANIMATION_PRESETS, LOOP_PRESETS, graphicDuration, sampleTrack, type LoopKind } from '@/domain/animations';
import { applyOneShotOutro, applyPersistentBehavior, graphicBehavior } from '@/domain/motion';
import { nodesToPath, scaleOutline } from '@/domain/shapeNodes';
import { kf } from '@/domain/scene';
import { uid } from '@/lib/utils';

const clampNumber = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface EditorState {
  theme: Theme | null;
  activeGraphicKey: string;
  selectedIds: string[];
  hoveredId: string | null;
  past: Theme[];
  future: Theme[];
  dirty: boolean;
  savedAt: string | null;
  zoom: number;
  pan: { x: number; y: number };
  showGrid: boolean;
  showSafeAreas: boolean;
  playhead: number;
  playing: boolean;
  loop: boolean;
  styleClipboard: ElementStyle | null;
  elementClipboard: SceneElement[] | null;
  keyframeClipboard: Keyframe[] | null;
  timelineZoom: number;
  expandedTracks: boolean;
  previewRequest: { ids: string[]; nonce: number } | null;

  loadTheme: (theme: Theme, graphicKey?: string) => void;
  applyRemoteTheme: (theme: Theme) => void;
  setActiveGraphic: (key: string) => void;
  setThemeMeta: (patch: Partial<Theme>) => void;
  setFonts: (patch: Partial<ThemeFonts>) => void;
  setPaletteColor: (key: keyof Theme['palette'], color: string) => void;
  saveTheme: () => void;
  markSaved: (at?: string) => void;

  select: (ids: string[]) => void;
  toggleSelect: (id: string, additive?: boolean) => void;
  clearSelection: () => void;
  selectedKeyframe: { trackId: string; keyId: string; elementId: string } | null;
  setSelectedKeyframe: (selection: { trackId: string; keyId: string; elementId: string } | null) => void;
  setHovered: (id: string | null) => void;
  updateElement: (id: string, patch: Partial<SceneElement>) => void;
  updateStyle: (id: string, patch: Partial<ElementStyle>) => void;
  updateElements: (ids: string[], patch: Partial<SceneElement>) => void;
  addElement: (el: SceneElement, select?: boolean) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  moveLayer: (id: string, toIndex: number) => void;
  nudgeLayer: (id: string, dir: -1 | 1) => void;
  toggleLock: (id: string) => void;
  toggleVisibility: (id: string) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  align: (kind: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  distribute: (axis: 'horizontal' | 'vertical') => void;
  copyStyle: () => void;
  pasteStyle: () => void;
  copyElements: () => void;
  pasteElements: () => void;

  setPlayhead: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setLoop: (loop: boolean) => void;
  setGraphicDuration: (duration: number) => void;
  setGraphicBehavior: (behavior: GraphicBehavior) => void;
  setFps: (fps: number) => void;
  setGraphicSize: (width: number, height: number) => void;
  renameGraphic: (key: string, name: string) => void;
  setGraphicBackground: (background: Graphic['background']) => void;
  upsertGraphic: (graphic: Graphic, select?: boolean) => void;
  removeGraphic: (key: string) => void;
  addKeyframe: (id?: string) => void;
  updateKeyframe: (trackId: string, keyframeId: string, patch: Partial<Keyframe>) => void;
  deleteKeyframe: (trackId: string, keyframeId: string) => void;
  applyAnimationPreset: (presetId: string, targetId?: string) => void;
  setElementLoop: (kind: LoopKind | null, duration?: number) => void;
  requestPreview: (ids: string[]) => void;
  applyInOut: (presetId?: string) => void;
  applyOutro: () => void;
  removeTracks: (elementIds: string[]) => void;
  copyKeyframes: (elementId: string) => void;
  pasteKeyframes: (elementId: string) => void;

  undo: () => void;
  redo: () => void;
  beginHistory: () => void;
  updateElementsLive: (ids: string[], patch: Partial<SceneElement>) => void;
  updateStyleLive: (id: string, patch: Partial<ElementStyle>) => void;
  updateKeyframeLive: (trackId: string, keyframeId: string, patch: Partial<Keyframe>) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  toggleGrid: () => void;
  toggleSafeAreas: () => void;
  setTimelineZoom: (zoom: number) => void;
}

export function activeGraphicOf(theme: Theme | null, key: string): Graphic | null {
  return theme?.graphics.find((g) => g.key === key) ?? theme?.graphics[0] ?? null;
}

function topLevelElements(g: Graphic): SceneElement[] {
  return g.elements;
}

function replaceGraphic(theme: Theme, key: string, next: Graphic): Theme {
  return { ...theme, graphics: theme.graphics.map((g) => (g.key === key ? next : g)) };
}

const HISTORY_LIMIT = 60;

/**
 * Path layers store their points in the layer's local coordinate space. When
 * the bounding box is resized we scale those points too, otherwise the SVG
 * shape keeps its old extents and spills outside the selection handles.
 */
function withScaledPath(el: SceneElement, patch: Partial<SceneElement>): Partial<SceneElement> {
  if (!el.nodes?.length || patch.nodes) return patch;
  const nextW = patch.w ?? el.w;
  const nextH = patch.h ?? el.h;
  if (nextW === el.w && nextH === el.h) return patch;
  if (!el.w || !el.h) return patch;
  const nodes = scaleOutline(el.nodes, nextW / el.w, nextH / el.h);
  return { ...patch, nodes, pathData: nodesToPath(nodes, el.pathClosed ?? true) };
}

function syncTransformKeyframes(g: Graphic, ids: string[], patch: Partial<SceneElement>, time: number): Graphic {
  const keys = ['x', 'y', 'w', 'h', 'rotation'] as const;
  if (!keys.some((k) => patch[k] != null)) return g;  let changed = false;
  const animations = g.animations.map((track) => {
    if (!ids.includes(track.elementId) || !track.keyframes.length) return track;
    const frames = [...track.keyframes].sort((a, b) => a.time - b.time);
    const last = frames[frames.length - 1];
    let target = time >= last.time - 0.02 ? last : frames.find((k) => Math.abs(k.time - time) <= 0.06);
    if (!target) {
      const el = g.elements.find((e) => e.id === track.elementId);
      const sampled = sampleTrack(track, time) ?? {};
      target = {
        id: uid('kf'),
        time,
        easing: 'power3.out',
        props: {
          x: sampled.x ?? el?.x,
          y: sampled.y ?? el?.y,
          w: sampled.w ?? el?.w,
          h: sampled.h ?? el?.h,
          rotation: sampled.rotation ?? el?.rotation ?? 0,
          opacity: sampled.opacity ?? 1,
          scale: sampled.scale ?? 1,
        },
      };
      track = { ...track, keyframes: [...track.keyframes, target] };
    }
    const props = { ...target.props };
    if (patch.x != null) props.x = patch.x;
    if (patch.y != null) props.y = patch.y;
    if (patch.w != null) props.w = patch.w;
    if (patch.h != null) props.h = patch.h;
    if (patch.rotation != null) props.rotation = patch.rotation;
    changed = true;
    return { ...track, keyframes: track.keyframes.map((k) => (k.id === target!.id ? { ...k, props } : k)) };
  });
  return changed ? { ...g, animations } : g;
}

export const useEditor = create<EditorState>((set, get) => {
  const snapshot = (): Theme | null => {
    const theme = get().theme;
    return theme ? structuredClone(theme) : null;
  };

  const mutateGraphic = (fn: (graphic: Graphic) => Graphic, record = true) => {
    const state = get();
    if (!state.theme) return;
    const current = activeGraphicOf(state.theme, state.activeGraphicKey);
    if (!current) return;
    const nextGraphic = fn(structuredClone(current));
    const nextTheme = replaceGraphic(state.theme, state.activeGraphicKey, nextGraphic);
    set({
      theme: nextTheme,
      dirty: true,
      ...(record ? { past: [...state.past, structuredClone(state.theme)].slice(-HISTORY_LIMIT), future: [] } : {}),
    });
  };

  const mutateTheme = (fn: (theme: Theme) => Theme) => {
    const state = get();
    if (!state.theme) return;
    const next = fn(structuredClone(state.theme));
    set({
      theme: next,
      dirty: true,
      past: [...state.past, structuredClone(state.theme)].slice(-HISTORY_LIMIT),
      future: [],
    });
  };

  const onlySelectedElement = (): SceneElement | undefined => {
    const state = get();
    const g = activeGraphicOf(state.theme, state.activeGraphicKey);
    if (!g || state.selectedIds.length !== 1) return undefined;
    return g.elements.find((e) => e.id === state.selectedIds[0]);
  };

  const setElements = (next: Graphic['elements']) => mutateGraphic((g) => ({ ...g, elements: next }));
  const setAnimations = (next: AnimationTrack[]) => mutateGraphic((g) => ({ ...g, animations: next }));

  return {
    theme: null,
    activeGraphicKey: 'scoreboard',
    selectedIds: [],
    selectedKeyframe: null,
    hoveredId: null,
    past: [],
    future: [],
    dirty: false,
    savedAt: null,
    zoom: 0.42,
    pan: { x: 0, y: 0 },
    showGrid: true,
    showSafeAreas: true,
    playhead: 0,
    playing: false,
    loop: false,
    previewRequest: null,
    styleClipboard: null,
    elementClipboard: null,
    keyframeClipboard: null,
    timelineZoom: 1,
    expandedTracks: false,

    loadTheme: (theme, graphicKey) => {
      const activeKey = graphicKey ?? theme.graphics[0]?.key ?? 'scoreboard';
      const active = theme.graphics.find((g) => g.key === activeKey) ?? theme.graphics[0];
      set({
        theme: structuredClone(theme),
        // A stale URL can point at a template that was removed or reset.
        activeGraphicKey: active?.key ?? activeKey,
        selectedIds: [],
        selectedKeyframe: null,
        past: [],
        future: [],
        dirty: false,
        savedAt: theme.updatedAt,
        playhead: active ? Math.max(0, graphicDuration(active) - 0.6) : 0,
        playing: false,
      });
    },

    setActiveGraphic: (key) => {
      const state = get();
      const graphic = activeGraphicOf(state.theme, key);
      set({
        activeGraphicKey: key,
        selectedIds: [],
        selectedKeyframe: null,
        playhead: graphic ? Math.max(0, graphicDuration(graphic) - 0.6) : 0,
        playing: false,
      });
    },

    applyRemoteTheme: (incoming) => {
      const state = get();
      if (!state.theme || state.theme.id !== incoming.id) return;
      const active = incoming.graphics.find((g) => g.key === state.activeGraphicKey) ?? incoming.graphics[0];
      set({
        theme: structuredClone(incoming),
        activeGraphicKey: active?.key ?? state.activeGraphicKey,
        selectedIds: state.selectedIds.filter((id) => active?.elements.some((el) => el.id === id)),
        selectedKeyframe: null,
        playhead: active ? Math.min(state.playhead, graphicDuration(active)) : state.playhead,
        savedAt: incoming.updatedAt,
        dirty: false,
        // Keep the local undo/redo stacks. Autosave and teammate sync must not
        // wipe the editor history, otherwise Ctrl+Z silently stops working.
      });
    },

    setThemeMeta: (patch) => mutateTheme((t) => ({ ...t, ...patch })),

    setFonts: (patch) =>
      mutateTheme((t) => {
        const keys = Object.keys(patch) as Array<keyof ThemeFonts>;
        const mapElements = (elements: SceneElement[]): SceneElement[] =>
          elements.map((el) => {
            if (el.type !== 'text') return el.children ? { ...el, children: mapElements(el.children) } : el;
            const current = el.style.fontFamily;
            const role = keys.find((key) => !current || current === t.fonts[key]);
            const nextFont = role ? patch[role] : undefined;
            return {
              ...el,
              ...(nextFont ? { style: { ...el.style, fontFamily: nextFont } } : {}),
              ...(el.children ? { children: mapElements(el.children) } : {}),
            };
          });
        return {
          ...t,
          fonts: { ...t.fonts, ...patch },
          graphics: t.graphics.map((graphic) => ({ ...graphic, elements: mapElements(graphic.elements) })),
        };
      }),

    setPaletteColor: (key, color) =>
      mutateTheme((t) => {
        const old = t.palette[key];
        const replaceIn = (value: string | undefined) =>
          value && old && value.toLowerCase().includes(old.toLowerCase()) ? value.replace(new RegExp(old, 'gi'), color) : value;
        const patchStyle = (style: SceneElement['style']): SceneElement['style'] => ({
          ...style,
          color: replaceIn(style.color),
          fill:
            style.fill?.type === 'solid'
              ? { ...style.fill, color: replaceIn(style.fill.color) ?? style.fill.color }
              : style.fill?.type === 'linear' || style.fill?.type === 'radial'
                ? { ...style.fill, stops: style.fill.stops.map((s) => ({ ...s, color: replaceIn(s.color) ?? s.color })) }
                : style.fill,
          strokes: style.strokes?.map((s) => ({ ...s, color: replaceIn(s.color) ?? s.color })),
          shadow: style.shadow ? { ...style.shadow, color: replaceIn(style.shadow.color) ?? style.shadow.color } : style.shadow,
          glow: style.glow ? { ...style.glow, color: replaceIn(style.glow.color) ?? style.glow.color } : style.glow,
          textShadow: replaceIn(style.textShadow),
        });
        return {
          ...t,
          palette: { ...t.palette, [key]: color },
          graphics: t.graphics.map((g) => ({
            ...g,
            background:
              g.background?.type === 'solid'
                ? { ...g.background, color: replaceIn(g.background.color) ?? g.background.color }
                : g.background?.type === 'linear' || g.background?.type === 'radial'
                  ? { ...g.background, stops: g.background.stops.map((s) => ({ ...s, color: replaceIn(s.color) ?? s.color })) }
                  : g.background,
            elements: g.elements.map((el) => ({ ...el, style: patchStyle(el.style) })),
          })),
        };
      }),

    saveTheme: () => set({ dirty: false, savedAt: new Date().toISOString() }),
    markSaved: (at) => set({ dirty: false, savedAt: at ?? new Date().toISOString() }),

    select: (ids) => set({ selectedIds: ids, selectedKeyframe: null }),
    toggleSelect: (id, additive = false) =>
      set((s) => {
        if (!additive) return { selectedIds: [id], selectedKeyframe: null };
        return {
          selectedIds: s.selectedIds.includes(id)
            ? s.selectedIds.filter((x) => x !== id)
            : [...s.selectedIds, id],
          selectedKeyframe: null,
        };
      }),
    clearSelection: () => set({ selectedIds: [], selectedKeyframe: null }),
    setSelectedKeyframe: (selection) => set({ selectedKeyframe: selection }),
    setHovered: (id) => set({ hoveredId: id }),

    updateElement: (id, patch) => {
      const state = get();
      mutateGraphic((g) => {
        const next = {
          ...g,
          elements: g.elements.map((e) => {
            if (e.id !== id) return e;
            const applied = withScaledPath(e, patch);
            return { ...e, ...applied, style: patch.style ? { ...e.style, ...patch.style } : e.style };
          }),
        };
        return syncTransformKeyframes(next, [id], patch, state.playhead);
      });
    },

    updateStyle: (id, patch) =>
      mutateGraphic((g) => ({
        ...g,
        elements: g.elements.map((e) => (e.id === id ? { ...e, style: { ...e.style, ...patch } } : e)),
      })),

    updateElements: (ids, patch) => {
      const state = get();
      mutateGraphic((g) => {
        const next = {
          ...g,
          elements: g.elements.map((e) => {
            if (!ids.includes(e.id)) return e;
            const applied = withScaledPath(e, patch);
            return { ...e, ...applied, style: patch.style ? { ...e.style, ...patch.style } : e.style };
          }),
        };
        return syncTransformKeyframes(next, ids, patch, state.playhead);
      });
    },

    addElement: (el, select = true) => {
      const state = get();
      const graphic = activeGraphicOf(state.theme, state.activeGraphicKey);
      const duration = graphic ? graphicDuration(graphic) : 4;
      const span = Math.min(2.5, Math.max(0.6, duration));
      const start = clampNumber(state.playhead, 0, Math.max(0, duration - span));
      const clip = el.type === 'this-over' || el.role === 'scorebar' ? el.clip : el.clip ?? { start, end: start + span };
      mutateGraphic((g) => ({ ...g, elements: [...g.elements, { ...el, ...(clip ? { clip } : {}) }] }));
      if (select) set({ selectedIds: [el.id], selectedKeyframe: null });
    },

    deleteSelected: () => {
      const state = get();
      const keyframe = state.selectedKeyframe;
      if (keyframe) {
        mutateGraphic((g) => ({
          ...g,
          animations: g.animations
            .map((track) => (track.id === keyframe.trackId ? { ...track, keyframes: track.keyframes.filter((k) => k.id !== keyframe.keyId) } : track))
            .filter((track) => track.keyframes.length > 0),
        }));
        set({ selectedKeyframe: null });
        return;
      }
      const ids = state.selectedIds;
      if (!ids.length) return;
      mutateGraphic((g) => ({
        ...g,
        elements: g.elements.filter((e) => !ids.includes(e.id)),
        animations: g.animations.filter((a) => !ids.includes(a.elementId)),
      }));
      set({ selectedIds: [] });
    },

    duplicateSelected: () => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g || !state.selectedIds.length) return;
      const copies: SceneElement[] = [];
      g.elements.forEach((e) => {
        if (!state.selectedIds.includes(e.id)) return;
        const clone = structuredClone(e);
        clone.id = uid('el');
        clone.name = `${e.name} copy`;
        clone.x += 24;
        clone.y += 24;
        clone.locked = false;
        copies.push(clone);
      });
      mutateGraphic((gr) => ({ ...gr, elements: [...gr.elements, ...copies] }));
      set({ selectedIds: copies.map((c) => c.id) });
    },

    moveLayer: (id, toIndex) =>
      mutateGraphic((g) => {
        const from = g.elements.findIndex((e) => e.id === id);
        if (from < 0) return g;
        const next = [...g.elements];
        const [item] = next.splice(from, 1);
        next.splice(Math.max(0, Math.min(next.length, toIndex)), 0, item);
        return { ...g, elements: next };
      }),

    nudgeLayer: (id, dir) =>
      mutateGraphic((g) => {
        const idx = g.elements.findIndex((e) => e.id === id);
        if (idx < 0) return g;
        const target = idx + dir;
        if (target < 0 || target >= g.elements.length) return g;
        const next = [...g.elements];
        [next[idx], next[target]] = [next[target], next[idx]];
        return { ...g, elements: next };
      }),

    toggleLock: (id) =>
      mutateGraphic((g) => ({ ...g, elements: g.elements.map((e) => (e.id === id ? { ...e, locked: !e.locked } : e)) })),

    toggleVisibility: (id) =>
      mutateGraphic((g) => ({ ...g, elements: g.elements.map((e) => (e.id === id ? { ...e, visible: !e.visible } : e)) })),

    groupSelected: () => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const items = g.elements.filter((e) => state.selectedIds.includes(e.id));
      if (items.length < 2) return;
      const minX = Math.min(...items.map((e) => e.x));
      const minY = Math.min(...items.map((e) => e.y));
      const maxX = Math.max(...items.map((e) => e.x + e.w));
      const maxY = Math.max(...items.map((e) => e.y + e.h));
      const children = items.map((e) => {
        const clone = structuredClone(e);
        clone.x -= minX;
        clone.y -= minY;
        return clone;
      });
      const group: SceneElement = {
        id: uid('group'),
        name: 'Group',
        type: 'group',
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        style: {},
        children,
      };
      const insertAt = Math.min(...items.map((e) => g.elements.indexOf(e)));
      const selectedSet = new Set(state.selectedIds);
      // Animation keyframes store absolute canvas coordinates. Once a layer
      // moves inside a group its coordinates become group-relative, so the
      // matching keyframes must be rebased too or the layer animates to its old
      // absolute position and appears to vanish.
      const animations = g.animations.map((entry) => {
        if (!selectedSet.has(entry.elementId)) return entry;
        return {
          ...entry,
          keyframes: entry.keyframes.map((frame) => ({
            ...frame,
            props: {
              ...frame.props,
              x: frame.props.x != null ? frame.props.x - minX : undefined,
              y: frame.props.y != null ? frame.props.y - minY : undefined,
            },
          })),
        };
      });
      mutateGraphic((gr) => {
        const remaining = gr.elements.filter((e) => !state.selectedIds.includes(e.id));
        remaining.splice(Math.min(insertAt, remaining.length), 0, group);
        return { ...gr, elements: remaining, animations };
      });
      set({ selectedIds: [group.id] });
    },

    ungroupSelected: () => {
      const selected = onlySelectedElement();
      if (!selected || selected.type !== 'group' || !selected.children?.length) return;
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const children = selected.children.map((c) => ({ ...structuredClone(c), x: c.x + selected.x, y: c.y + selected.y }));
      const idx = g.elements.findIndex((e) => e.id === selected.id);
      const childIds = new Set(children.map((child) => child.id));
      const animations = g.animations
        .filter((entry) => entry.elementId !== selected.id)
        .map((entry) => {
          if (!childIds.has(entry.elementId)) return entry;
          return {
            ...entry,
            keyframes: entry.keyframes.map((frame) => ({
              ...frame,
              props: {
                ...frame.props,
                x: frame.props.x != null ? frame.props.x + selected.x : undefined,
                y: frame.props.y != null ? frame.props.y + selected.y : undefined,
              },
            })),
          };
        });
      mutateGraphic((gr) => {
        const next = [...gr.elements];
        next.splice(idx, 1, ...children);
        return { ...gr, elements: next, animations };
      });
      set({ selectedIds: children.map((c) => c.id) });
    },

    align: (kind) => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const ids = state.selectedIds;
      const items = g.elements.filter((e) => ids.includes(e.id));
      if (!items.length) return;
      const bounds =
        items.length === 1
          ? { x: 0, y: 0, w: g.width, h: g.height }
          : {
              x: Math.min(...items.map((e) => e.x)),
              y: Math.min(...items.map((e) => e.y)),
              w: Math.max(...items.map((e) => e.x + e.w)) - Math.min(...items.map((e) => e.x)),
              h: Math.max(...items.map((e) => e.y + e.h)) - Math.min(...items.map((e) => e.y)),
            };
      mutateGraphic((gr) => ({
        ...gr,
        elements: gr.elements.map((e) => {
          if (!ids.includes(e.id)) return e;
          if (kind === 'left') return { ...e, x: bounds.x };
          if (kind === 'center') return { ...e, x: bounds.x + (bounds.w - e.w) / 2 };
          if (kind === 'right') return { ...e, x: bounds.x + bounds.w - e.w };
          if (kind === 'top') return { ...e, y: bounds.y };
          if (kind === 'middle') return { ...e, y: bounds.y + (bounds.h - e.h) / 2 };
          return { ...e, y: bounds.y + bounds.h - e.h };
        }),
      }));
    },

    distribute: (axis) => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g || state.selectedIds.length < 3) return;
      const items = g.elements.filter((e) => state.selectedIds.includes(e.id)).sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
      const first = items[0];
      const last = items[items.length - 1];
      const total = axis === 'horizontal' ? last.x + last.w - first.x : last.y + last.h - first.y;
      const used = items.reduce((n, e) => n + (axis === 'horizontal' ? e.w : e.h), 0);
      const gap = (total - used) / (items.length - 1);
      let cursor = axis === 'horizontal' ? first.x : first.y;
      const positions = new Map(items.map((e) => {
        const pos = cursor;
        cursor += (axis === 'horizontal' ? e.w : e.h) + gap;
        return [e.id, pos] as const;
      }));
      mutateGraphic((gr) => ({
        ...gr,
        elements: gr.elements.map((e) => {
          if (!positions.has(e.id)) return e;
          return axis === 'horizontal' ? { ...e, x: positions.get(e.id)! } : { ...e, y: positions.get(e.id)! };
        }),
      }));
    },

    copyStyle: () => {
      const el = onlySelectedElement();
      if (el) set({ styleClipboard: structuredClone(el.style) });
    },
    pasteStyle: () => {
      const state = get();
      if (!state.styleClipboard || !state.selectedIds.length) return;
      mutateGraphic((g) => ({
        ...g,
        elements: g.elements.map((e) => (state.selectedIds.includes(e.id) ? { ...e, style: structuredClone(state.styleClipboard!) } : e)),
      }));
    },
    copyElements: () => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const items = g.elements.filter((e) => state.selectedIds.includes(e.id));
      if (items.length) set({ elementClipboard: structuredClone(items) });
    },
    pasteElements: () => {
      const state = get();
      const clip = state.elementClipboard;
      if (!clip?.length) return;
      const copies = clip.map((e) => {
        const clone = structuredClone(e);
        clone.id = uid('el');
        clone.x += 30;
        clone.y += 30;
        return clone;
      });
      mutateGraphic((g) => ({ ...g, elements: [...g.elements, ...copies] }));
      set({ selectedIds: copies.map((c) => c.id) });
    },

    setPlayhead: (time) => set({ playhead: Math.max(0, time) }),
    setPlaying: (playing) => set({ playing }),
    togglePlaying: () =>
      set((s) => {
        const g = activeGraphicOf(s.theme, s.activeGraphicKey);
        const end = g ? graphicDuration(g) : 0;
        const restart = !s.playing && s.playhead >= end - 1;
        return { playing: !s.playing, playhead: restart ? 0 : s.playhead };
      }),
    setLoop: (loop) => set({ loop }),

    setGraphicDuration: (duration) =>
      mutateGraphic((g) => {
        const next = { ...g, duration: Math.max(0.2, duration) };
        return graphicBehavior(next) === 'one-shot' ? applyOneShotOutro(next) : applyPersistentBehavior(next);
      }),
    setGraphicBehavior: (behavior) =>
      mutateGraphic((g) => {
        const next = { ...g, behavior };
        return behavior === 'one-shot' ? applyOneShotOutro(next) : applyPersistentBehavior(next);
      }),
    setFps: (fps) => mutateGraphic((g) => ({ ...g, fps })),
    setGraphicSize: (width, height) => mutateGraphic((g) => ({ ...g, width: Math.max(64, Math.round(width)), height: Math.max(64, Math.round(height)) })),
    renameGraphic: (key, name) => mutateTheme((t) => ({ ...t, graphics: t.graphics.map((g) => (g.key === key ? { ...g, name } : g)) })),
    setGraphicBackground: (background) => mutateGraphic((g) => ({ ...g, background })),

    upsertGraphic: (graphic, select = true) => {
      const state = get();
      if (!state.theme) return;
      const exists = state.theme.graphics.some((g) => g.key === graphic.key || g.id === graphic.id);
      const next = exists
        ? state.theme.graphics.map((g) => (g.key === graphic.key || g.id === graphic.id ? graphic : g))
        : [...state.theme.graphics, graphic];
      mutateTheme((t) => ({ ...t, graphics: next }));
      if (select) set({ activeGraphicKey: graphic.key, selectedIds: [], playhead: Math.max(0, graphicDuration(graphic) - 0.6), playing: false });
    },

    removeGraphic: (key) => {
      const state = get();
      if (!state.theme || state.theme.graphics.length <= 1) return;
      const next = state.theme.graphics.filter((g) => g.key !== key);
      mutateTheme((t) => ({ ...t, graphics: next }));
      if (state.activeGraphicKey === key) {
        set({ activeGraphicKey: next[0].key, selectedIds: [], playhead: 0, playing: false });
      }
    },

    addKeyframe: (id) => {
      const state = get();
      const targetId = id ?? state.selectedIds[0];
      if (!targetId) return;
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      const el = g?.elements.find((e) => e.id === targetId);
      if (!g || !el) return;
      const time = state.playhead;
      const existing = g.animations.find((a) => a.elementId === targetId);
      const sampled = existing ? sampleTrack(existing, time) : null;
      const frame: Keyframe = {
        id: uid('kf'),
        time,
        easing: 'power3.out' as EasingName,
        props: {
          x: sampled?.x ?? el.x,
          y: sampled?.y ?? el.y,
          w: sampled?.w ?? el.w,
          h: sampled?.h ?? el.h,
          rotation: sampled?.rotation ?? el.rotation,
          opacity: sampled?.opacity ?? 1,
          scale: sampled?.scale ?? 1,
        },
      };
      if (!existing) {
        const track: AnimationTrack = { id: uid('track'), elementId: targetId, name: `Motion · ${el.name}`, keyframes: [frame] };
        setAnimations([...g.animations, track]);
      } else {
        setAnimations(
          g.animations.map((a) =>
            a.id === existing.id
              ? { ...a, keyframes: [...a.keyframes.filter((k) => Math.abs(k.time - time) > 0.02), frame].sort((x, y) => x.time - y.time) }
              : a,
          ),
        );
      }
      set({ selectedIds: [targetId] });
    },

    updateKeyframe: (trackId, keyframeId, patch) =>
      setAnimations(
        (activeGraphicOf(get().theme, get().activeGraphicKey)?.animations ?? []).map((a) =>
          a.id === trackId
            ? { ...a, keyframes: a.keyframes.map((k) => (k.id === keyframeId ? { ...k, ...patch, props: patch.props ? { ...k.props, ...patch.props } : k.props } : k)) }
            : a,
        ),
      ),

    deleteKeyframe: (trackId, keyframeId) => {
      setAnimations(
        (activeGraphicOf(get().theme, get().activeGraphicKey)?.animations ?? [])
          .map((a) => (a.id === trackId ? { ...a, keyframes: a.keyframes.filter((k) => k.id !== keyframeId) } : a))
          .filter((a) => a.keyframes.length > 0),
      );
      const selection = get().selectedKeyframe;
      if (selection && selection.trackId === trackId && selection.keyId === keyframeId) {
        set({ selectedKeyframe: null });
      }
    },

    applyAnimationPreset: (presetId, targetId) => {
      const state = get();
      const preset = ANIMATION_PRESETS.find((p) => p.id === presetId);
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!preset || !g) return;
      const ids = targetId ? [targetId] : state.selectedIds;
      if (!ids.length) return;
      const next = [...g.animations];
      ids.forEach((id, index) => {
        const el = g.elements.find((e) => e.id === id);
        if (!el) return;
        const built = preset.build(el);
        const offset = ids.length > 1 && preset.group !== 'Event' ? index * 0.07 : 0;
        const track = offset ? { ...built, keyframes: built.keyframes.map((k) => ({ ...k, time: +(k.time + offset).toFixed(3) })) } : built;
        const idx = next.findIndex((a) => a.elementId === id);
        if (idx >= 0) next[idx] = track;
        else next.push(track);
      });
      mutateGraphic((gr) => ({ ...gr, animations: next, duration: Math.max(gr.duration, preset.duration + 0.6 + ids.length * 0.07) }));
      set({ selectedIds: ids, loop: false });
      get().requestPreview(ids);
    },

    setElementLoop: (kind, duration) => {
      const state = get();
      const ids = state.selectedIds;
      if (!ids.length) return;
      if (!kind) {
        get().updateElements(ids, { loop: undefined });
        return;
      }
      const fallback = LOOP_PRESETS.find((p) => p.id === kind)?.duration ?? 3;
      const seconds = Math.max(0.4, Math.min(60, duration ?? fallback));
      get().updateElements(ids, { loop: { kind, duration: seconds } });
      set({ loop: false });
    },

    requestPreview: (ids) => {
      if (!ids.length) return;
      set((s) => ({ previewRequest: { ids, nonce: (s.previewRequest?.nonce ?? 0) + 1 } }));
    },

    applyInOut: (presetId = 'broadcast-reveal') => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const ids = state.selectedIds.length
        ? state.selectedIds
        : g.elements.filter((e) => e.visible && !e.locked).map((e) => e.id);
      if (!ids.length) return;
      const preset = ANIMATION_PRESETS.find((p) => p.id === presetId) ?? ANIMATION_PRESETS[0];
      const duration = Math.max(g.duration, 3.4);
      const outStart = duration - 0.5;
      const retiming = duration > 2.6 ? Math.min(0.25, (duration - 2.4) / 4) : 0;
      const next = g.animations.filter((a) => !ids.includes(a.elementId));
      ids.forEach((id, index) => {
        const el = g.elements.find((e) => e.id === id);
        if (!el) return;
        const built = preset.build(el);
        const delay = ids.length > 1 ? index * 0.04 : 0;
        const frames = built.keyframes.map((k) => ({
          ...k,
          id: uid('kf'),
          time: +(Math.min(outStart - 0.12, k.time + delay + retiming)).toFixed(3),
        }));
        frames.push(
          kf(outStart, { x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity, scale: 1 }, 'none'),
          kf(duration, { x: el.x, y: el.y - 42, w: el.w, h: el.h, rotation: el.rotation, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
        );
        next.push({
          id: uid('track'),
          elementId: id,
          name: `In / Out · ${el.name}`,
          keyframes: frames.sort((a, b) => a.time - b.time),
        });
      });
      mutateGraphic((gr) => ({ ...gr, animations: next, duration }));
      set({ selectedIds: ids, playhead: Math.max(0, duration - 0.55), playing: false, loop: false });
    },

    applyOutro: () => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const ids = state.selectedIds.length
        ? state.selectedIds
        : g.elements.filter((e) => e.visible && !e.locked).map((e) => e.id);
      if (!ids.length) return;
      const duration = Math.max(g.duration, 3.4);
      const outStart = duration - 0.5;
      const next = [...g.animations];
      ids.forEach((id) => {
        const el = g.elements.find((e) => e.id === id);
        if (!el) return;
        const idx = next.findIndex((a) => a.elementId === id);
        const outroFrames = [
          kf(outStart, { x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity, scale: 1 }, 'none'),
          kf(duration, { x: el.x, y: el.y - 42, w: el.w, h: el.h, rotation: el.rotation, opacity: 0, scale: 0.985, blur: 2 }, 'power2.in'),
        ];
        if (idx >= 0) {
          const frames = [...next[idx].keyframes.filter((k) => k.time < outStart - 0.01), ...outroFrames].sort((a, b) => a.time - b.time);
          next[idx] = { ...next[idx], keyframes: frames };
        } else {
          next.push({ id: uid('track'), elementId: id, name: `Out · ${el.name}`, keyframes: outroFrames });
        }
      });
      mutateGraphic((gr) => ({ ...gr, animations: next, duration }));
      set({ selectedIds: ids, playing: false, loop: false });
    },

    removeTracks: (elementIds) =>
      mutateGraphic((g) => ({ ...g, animations: g.animations.filter((a) => !elementIds.includes(a.elementId)) })),

    copyKeyframes: (elementId) => {
      const g = activeGraphicOf(get().theme, get().activeGraphicKey);
      const track = g?.animations.find((a) => a.elementId === elementId);
      if (track) set({ keyframeClipboard: structuredClone(track.keyframes) });
    },

    pasteKeyframes: (elementId) => {
      const state = get();
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      const el = g?.elements.find((e) => e.id === elementId);
      if (!g || !el || !state.keyframeClipboard?.length) return;
      const keyframes = state.keyframeClipboard.map((k) => ({ ...structuredClone(k), id: uid('kf') }));
      const track: AnimationTrack = { id: uid('track'), elementId, name: `Motion · ${el.name}`, keyframes };
      mutateGraphic((gr) => ({ ...gr, animations: [...gr.animations.filter((a) => a.elementId !== elementId), track] }));
    },

    undo: () => {
      const state = get();
      if (!state.past.length || !state.theme) return;
      const previous = state.past[state.past.length - 1];
      set({
        theme: previous,
        past: state.past.slice(0, -1),
        future: [structuredClone(state.theme), ...state.future].slice(0, HISTORY_LIMIT),
        dirty: true,
        selectedIds: state.selectedIds.filter((id) => previous.graphics.some((g) => g.elements.some((e) => e.id === id))),
      });
    },

    redo: () => {
      const state = get();
      if (!state.future.length || !state.theme) return;
      const next = state.future[0];
      set({
        theme: next,
        future: state.future.slice(1),
        past: [...state.past, structuredClone(state.theme)].slice(-HISTORY_LIMIT),
        dirty: true,
      });
    },

    beginHistory: () => {
      const state = get();
      if (!state.theme) return;
      set({
        past: [...state.past, structuredClone(state.theme)].slice(-HISTORY_LIMIT),
        future: [],
        dirty: true,
      });
    },

    updateElementsLive: (ids, patch) => {
      const state = get();
      if (!state.theme) return;
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      const elements = g.elements.map((e) => {
        if (!ids.includes(e.id)) return e;
        const applied = withScaledPath(e, patch);
        return { ...e, ...applied, style: patch.style ? { ...e.style, ...patch.style } : e.style };
      });
      const nextGraphic = syncTransformKeyframes({ ...g, elements }, ids, patch, state.playhead);
      set({ theme: replaceGraphic(state.theme, state.activeGraphicKey, nextGraphic), dirty: true });
    },

    updateKeyframeLive: (trackId, keyframeId, patch) => {
      const state = get();
      if (!state.theme) return;
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      set({
        theme: replaceGraphic(state.theme, state.activeGraphicKey, {
          ...g,
          animations: g.animations.map((a) =>
            a.id === trackId
              ? { ...a, keyframes: a.keyframes.map((k) => (k.id === keyframeId ? { ...k, ...patch, props: patch.props ? { ...k.props, ...patch.props } : k.props } : k)) }
              : a,
          ),
        }),
        dirty: true,
      });
    },

    updateStyleLive: (id, patch) => {
      const state = get();
      if (!state.theme) return;
      const g = activeGraphicOf(state.theme, state.activeGraphicKey);
      if (!g) return;
      set({
        theme: replaceGraphic(state.theme, state.activeGraphicKey, {
          ...g,
          elements: g.elements.map((e) => (e.id === id ? { ...e, style: { ...e.style, ...patch } } : e)),
        }),
        dirty: true,
      });
    },

    setZoom: (zoom) => set({ zoom: Math.min(2, Math.max(0.08, zoom)) }),
    setPan: (pan) => set({ pan }),
    toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
    toggleSafeAreas: () => set((s) => ({ showSafeAreas: !s.showSafeAreas })),
    setTimelineZoom: (zoom) => set({ timelineZoom: Math.min(4, Math.max(0.25, zoom)) }),
  };
});

export function useActiveGraphic(): Graphic | null {
  return useEditor((s) => activeGraphicOf(s.theme, s.activeGraphicKey));
}

export function useSelectedElements(): SceneElement[] {
  return useEditor(
    useShallow((s) => {
      const g = activeGraphicOf(s.theme, s.activeGraphicKey);
      if (!g) return [];
      return g.elements.filter((e) => s.selectedIds.includes(e.id));
    }),
  );
}

export function activeDuration(g: Graphic | null): number {
  return g ? graphicDuration(g) : 0;
}
