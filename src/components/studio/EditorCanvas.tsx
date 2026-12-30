import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Circle,
  Copy,
  CornerUpLeft,
  Diamond,
  Eye,
  EyeOff,
  Frame,
  Group,
  Hand,
  Image as ImageIcon,
  Lock,
  Maximize,
  MousePointer2,
  Move,
  Pentagon,
  Pencil,
  RotateCw,
  Shapes,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Ungroup,
  Unlock,
  ZoomIn,
  ZoomOut,
  Grid3x3,
  Scan,
  type LucideIcon,
} from 'lucide-react';
import type { Graphic, SceneElement, ShapeNode, Theme } from '@/domain/types';
import { useEditor } from '@/store/editorStore';
import { BroadcastBackdrop, GraphicStage } from '@/renderer/GraphicsRenderer';
import { primitiveBlock, typeBlock, PORTRAIT_FALLBACK } from '@/domain/components';
import { image } from '@/domain/scene';
import { handlesForNode, mirrorHalf, nodesToPath, outlineForElement, type MirrorDirection } from '@/domain/shapeNodes';
import { buildInsertElement, centreElementAt, hasInsertPayload, readInsertPayload } from '@/lib/dragInsert';
import { cn, clamp } from '@/lib/utils';
import { IconButton } from '@/components/ui';

interface Interaction {
  mode: 'move' | 'resize' | 'rotate' | 'marquee' | 'pan' | 'draw' | 'node';
  startX: number;
  startY: number;
  handle?: string;
  origin: SceneElement[];
  originPan?: { x: number; y: number };
  startRotation?: number;
  startAngle?: number;
  moved: boolean;
  historyStarted: boolean;
  bbox?: { x: number; y: number; w: number; h: number };
  drawStart?: { x: number; y: number };
  nodeEdit?: {
    id: string;
    kind: 'anchor' | 'in' | 'out';
    index: number;
    nodes: ShapeNode[];
    closed: boolean;
  };
}

type DrawTool = 'text' | 'rect' | 'circle' | 'ellipse' | 'triangle' | 'polygon' | 'diamond' | 'star' | 'arrow' | 'image';
type Tool = 'select' | 'hand' | DrawTool;

const isDrawTool = (tool: Tool): tool is DrawTool => tool !== 'select' && tool !== 'hand';

const SHAPE_TOOLS: Array<{ tool: DrawTool; label: string; icon: LucideIcon }> = [
  { tool: 'rect', label: 'Rectangle', icon: Square },
  { tool: 'circle', label: 'Circle', icon: Circle },
  { tool: 'ellipse', label: 'Ellipse', icon: Circle },
  { tool: 'triangle', label: 'Triangle', icon: Triangle },
  { tool: 'polygon', label: 'Pentagon', icon: Pentagon },
  { tool: 'diamond', label: 'Diamond', icon: Diamond },
  { tool: 'star', label: 'Star', icon: Star },
  { tool: 'arrow', label: 'Arrow', icon: ArrowRight },
];

const isShapeTool = (tool: Tool) => SHAPE_TOOLS.some((shape) => shape.tool === tool);

const HANDLES = [
  ['nw', -0.5, -0.5],
  ['n', 0, -0.5],
  ['ne', 0.5, -0.5],
  ['e', 0.5, 0],
  ['se', 0.5, 0.5],
  ['s', 0, 0.5],
  ['sw', -0.5, 0.5],
  ['w', -0.5, 0],
] as const;

const SYMMETRY_ACTIONS: Array<{ direction: MirrorDirection; label: string; title: string }> = [
  { direction: 'top', label: 'Top → bottom', title: 'Copy the top half onto the bottom half' },
  { direction: 'bottom', label: 'Bottom → top', title: 'Copy the bottom half onto the top half' },
  { direction: 'left', label: 'Left → right', title: 'Copy the left half onto the right half' },
  { direction: 'right', label: 'Right → left', title: 'Copy the right half onto the left half' },
];

export function EditorCanvas({ graphic, theme, data }: { graphic: Graphic; theme: Theme; data: unknown }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const interaction = useRef<Interaction | null>(null);
  const onMoveRef = useRef<(e: PointerEvent) => void>(() => {});
  const onUpRef = useRef<(e?: PointerEvent | null) => void>(() => {});
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [rotateGuide, setRotateGuide] = useState<{ cx: number; cy: number; x: number; y: number; angle: number; snapped: boolean } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [shapesOpen, setShapesOpen] = useState(false);
  const shapeMenuRef = useRef<HTMLDivElement>(null);
  const [drawPreview, setDrawPreview] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeNode, setActiveNode] = useState<number | null>(null);
  const [showBackdrop, setShowBackdrop] = useState(false);

  const zoom = useEditor((s) => s.zoom);
  const pan = useEditor((s) => s.pan);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const selectedIds = useEditor((s) => s.selectedIds);
  const showGrid = useEditor((s) => s.showGrid);
  const showSafeAreas = useEditor((s) => s.showSafeAreas);
  const previewRequest = useEditor((s) => s.previewRequest);
  const [soloPreview, setSoloPreview] = useState<{ ids: string[]; time: number } | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const previewTimer = useRef<number | null>(null);
  const graphicRef = useRef(graphic);
  graphicRef.current = graphic;
  const setZoom = useEditor((s) => s.setZoom);
  const setPan = useEditor((s) => s.setPan);
  const toggleGrid = useEditor((s) => s.toggleGrid);
  const toggleSafeAreas = useEditor((s) => s.toggleSafeAreas);
  const toggleSelect = useEditor((s) => s.toggleSelect);
  const select = useEditor((s) => s.select);
  const clearSelection = useEditor((s) => s.clearSelection);
  const addElement = useEditor((s) => s.addElement);
  const beginHistory = useEditor((s) => s.beginHistory);
  const updateElementsLive = useEditor((s) => s.updateElementsLive);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const setPlaying = useEditor((s) => s.setPlaying);

  useEffect(() => {
    if (!previewRequest) return;
    const tracks = graphicRef.current.animations.filter((a) => previewRequest.ids.includes(a.elementId));
    if (!tracks.length) return;
    const times = tracks.flatMap((t) => t.keyframes.map((k) => k.time));
    if (!times.length) return;
    const startAt = Math.min(...times, 0);
    const end = Math.max(...times, 0.2) + 0.25;
    const started = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(end, startAt + (now - started) / 1000);
      setSoloPreview({ ids: previewRequest.ids, time: t });
      if (t < end) {
        raf = requestAnimationFrame(tick);
      } else {
        previewTimer.current = window.setTimeout(() => setSoloPreview(null), 250);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (previewTimer.current) {
        clearTimeout(previewTimer.current);
        previewTimer.current = null;
      }
    };
  }, [previewRequest]);

  useEffect(() => {
    if (playing) setSoloPreview(null);
  }, [playing]);

  const selected = graphic.elements.filter(
    (e) => selectedIds.includes(e.id) && (!e.clip || (playhead >= e.clip.start - 0.0001 && playhead < e.clip.end - 0.0001)),
  );
  const bbox = selected.length
    ? {
        x: Math.min(...selected.map((e) => e.x)),
        y: Math.min(...selected.map((e) => e.y)),
        w: Math.max(...selected.map((e) => e.x + e.w)) - Math.min(...selected.map((e) => e.x)),
        h: Math.max(...selected.map((e) => e.y + e.h)) - Math.min(...selected.map((e) => e.y)),
      }
    : null;
  const single = selected.length === 1 ? selected[0] : null;
  const selectionLabel = (() => {
    if (!bbox) return null;
    if (!single) return { x: bbox.x, y: bbox.y };
    const radians = (single.rotation * Math.PI) / 180;
    const cx = bbox.x + bbox.w / 2;
    const cy = bbox.y + bbox.h / 2;
    const dx = bbox.x - cx;
    const dy = bbox.y - cy;
    return {
      x: cx + dx * Math.cos(radians) - dy * Math.sin(radians),
      y: cy + dx * Math.sin(radians) + dy * Math.cos(radians),
    };
  })();
  const editingEl = editingId ? graphic.elements.find((el) => el.id === editingId) : undefined;
  const editingOutline = editingEl ? outlineForElement(editingEl) : null;
  const activeShapeNode = editingOutline && activeNode != null ? editingOutline.nodes[activeNode] : undefined;
  const activeHandles = editingOutline && activeNode != null ? handlesForNode(editingOutline.nodes, activeNode, editingOutline.closed) : null;
  const ActiveShapeIcon = SHAPE_TOOLS.find((shape) => shape.tool === tool)?.icon ?? Shapes;

  const fit = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const next = Math.min((rect.width - 140) / graphic.width, (rect.height - 110) / graphic.height);
    setZoom(clamp(next, 0.08, 1.4));
    setPan({ x: 0, y: 0 });
  };

  useLayoutEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphic.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setEditingId(null);
          setActiveNode(null);
        } else if (shapesOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setShapesOpen(false);
        } else {
          setTool('select');
          setDrawPreview(null);
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [editingId, shapesOpen]);

  useEffect(() => {
    if (!shapesOpen) return;
    const close = (e: PointerEvent) => {
      if (!shapeMenuRef.current?.contains(e.target as Node)) setShapesOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [shapesOpen]);

  useEffect(() => {
    if (!editingId) return;
    const stillExists = graphic.elements.some((el) => el.id === editingId);
    if (!stillExists || !selectedIds.includes(editingId)) {
      setEditingId(null);
      setActiveNode(null);
    }
  }, [editingId, graphic.elements, selectedIds]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const next = clamp(zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.08, 1.6);
        setZoom(next);
      } else {
        setPan({ x: pan.x - e.deltaX, y: pan.y - e.deltaY });
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [zoom, pan, setZoom, setPan]);

  useEffect(() => {
    if (!context) return;
    const close = () => setContext(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [context]);

  const toDesign = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom };
  };

  const onInsertDragOver = (e: React.DragEvent) => {
    if (!hasInsertPayload(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dropActive) setDropActive(true);
  };

  const onInsertDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDropActive(false);
  };

  const onInsertDrop = (e: React.DragEvent) => {
    if (!hasInsertPayload(e)) return;
    e.preventDefault();
    setDropActive(false);
    const payload = readInsertPayload(e);
    if (!payload) return;
    const el = buildInsertElement(payload, theme);
    if (!el) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const point = {
      x: clamp((e.clientX - rect.left) / zoom, 0, graphic.width),
      y: clamp((e.clientY - rect.top) / zoom, 0, graphic.height),
    };
    addElement(centreElementAt(el, point, { width: graphic.width, height: graphic.height }));
  };

  const findTopLevelId = (target: HTMLElement | null): string | undefined => {
    let node: HTMLElement | null = target;
    while (node) {
      const id = node.dataset?.elementId;
      if (id && graphic.elements.some((e) => e.id === id)) return id;
      node = node.parentElement;
    }
    return undefined;
  };

  const pushHistoryOnce = (it: Interaction) => {
    if (!it.historyStarted) {
      beginHistory();
      it.historyStarted = true;
    }
  };

  const primaryOrigin = () => interaction.current?.origin[0];

  const beginShapeEdit = (e: React.MouseEvent) => {
    if (isDrawTool(tool) || tool === 'hand') return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-shape-overlay]')) return;
    const id = findTopLevelId(target);
    if (!id) {
      setEditingId(null);
      setActiveNode(null);
      return;
    }
    if (editingId === id) {
      setEditingId(null);
      setActiveNode(null);
      return;
    }
    const element = graphic.elements.find((el) => el.id === id);
    if (!element || element.locked || !outlineForElement(element)) return;
    select([id]);
    setEditingId(id);
    setActiveNode(0);
  };

  const beginNodeDrag = (e: React.PointerEvent, kind: 'anchor' | 'in' | 'out', index: number) => {
    if (!editingEl || !editingOutline) return;
    e.preventDefault();
    e.stopPropagation();
    setActiveNode(index);
    const nodes = structuredClone(editingOutline.nodes);
    const node = nodes[index];
    const handles = handlesForNode(nodes, index, editingOutline.closed);
    if (node && handles) {
      if (kind === 'in' && !node.in) node.in = { ...handles.in };
      if (kind === 'out' && !node.out) node.out = { ...handles.out };
    }
    interaction.current = {
      mode: 'node',
      startX: e.clientX,
      startY: e.clientY,
      origin: [structuredClone(editingEl)],
      moved: false,
      historyStarted: false,
      nodeEdit: {
        id: editingEl.id,
        kind,
        index,
        nodes,
        closed: editingOutline.closed,
      },
    };
  };

  const applySymmetry = (direction: MirrorDirection) => {
    if (!editingEl || !editingOutline) return;
    const next = mirrorHalf(editingOutline.nodes, direction);
    beginHistory();
    updateElementsLive([editingEl.id], {
      type: 'path',
      nodes: next,
      pathClosed: editingOutline.closed,
      pathData: nodesToPath(next, editingOutline.closed),
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || tool === 'hand') {
      e.preventDefault();
      const it: Interaction = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origin: [],
        originPan: { ...pan },
        moved: false,
        historyStarted: false,
      };
      interaction.current = it;
      return;
    }
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (isDrawTool(tool)) {
      e.preventDefault();
      const pt = toDesign(e.clientX, e.clientY);
      interaction.current = {
        mode: 'draw',
        startX: e.clientX,
        startY: e.clientY,
        origin: [],
        moved: false,
        historyStarted: false,
        drawStart: pt,
      };
      setDrawPreview({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }
    const hasHandle = target.dataset.handle;
    if (hasHandle && bbox) {
      // Stop text selection / native drags so the browser never fires pointercancel mid-resize.
      e.preventDefault();
      e.stopPropagation();
      if (hasHandle === 'rotate') {
        const center = { x: bbox.x + bbox.w / 2, y: bbox.y + bbox.h / 2 };
        const pt = toDesign(e.clientX, e.clientY);
        interaction.current = {
          mode: 'rotate',
          startX: e.clientX,
          startY: e.clientY,
          origin: selected.map((el) => structuredClone(el)),
          startRotation: single?.rotation ?? 0,
          startAngle: Math.atan2(pt.y - center.y, pt.x - center.x),
          moved: false,
          historyStarted: false,
          bbox,
        };
        return;
      }
      interaction.current = {
        mode: 'resize',
        startX: e.clientX,
        startY: e.clientY,
        handle: hasHandle,
        origin: selected.map((el) => structuredClone(el)),
        moved: false,
        historyStarted: false,
        bbox,
      };
      return;
    }

    const id = findTopLevelId(target);
    if (id) {
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      const state = useEditor.getState();
      if (!state.selectedIds.includes(id)) {
        toggleSelect(id, additive);
      } else if (additive) {
        toggleSelect(id, true);
      }
      const element = graphic.elements.find((el) => el.id === id);
      const nextSelected = useEditor.getState().selectedIds;
      if (element?.locked) return;
      interaction.current = {
        mode: 'move',
        startX: e.clientX,
        startY: e.clientY,
        origin: graphic.elements.filter((el) => nextSelected.includes(el.id)).map((el) => structuredClone(el)),
        moved: false,
        historyStarted: false,
      };
      return;
    }

    if (e.target === e.currentTarget || (e.target as HTMLElement).closest('[data-canvas-bg]')) {
      const pt = toDesign(e.clientX, e.clientY);
      if (!e.shiftKey) clearSelection();
      interaction.current = {
        mode: 'marquee',
        startX: e.clientX,
        startY: e.clientY,
        origin: [],
        moved: false,
        historyStarted: false,
        bbox: { x: pt.x, y: pt.y, w: 0, h: 0 },
      };
      setMarquee({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const it = interaction.current;
    if (!it) return;
    const dx = (e.clientX - it.startX) / zoom;
    const dy = (e.clientY - it.startY) / zoom;
    if (!it.moved && Math.abs(e.clientX - it.startX) + Math.abs(e.clientY - it.startY) < 2) return;
    it.moved = true;

    if (it.mode === 'pan') {
      setPan({ x: (it.originPan?.x ?? 0) + (e.clientX - it.startX), y: (it.originPan?.y ?? 0) + (e.clientY - it.startY) });
      return;
    }

    if (it.mode === 'node' && it.nodeEdit) {
      const { id, kind, index, closed } = it.nodeEdit;
      pushHistoryOnce(it);
      const nodes = structuredClone(it.nodeEdit.nodes);
      const element = it.origin[0];
      const radians = (-(element?.rotation ?? 0) * Math.PI) / 180;
      const worldX = (e.clientX - it.startX) / zoom;
      const worldY = (e.clientY - it.startY) / zoom;
      const dx = worldX * Math.cos(radians) - worldY * Math.sin(radians);
      const dy = worldX * Math.sin(radians) + worldY * Math.cos(radians);
      const node = nodes[index];
      if (!node) return;
      if (kind === 'anchor') {
        node.x += dx;
        node.y += dy;
        if (node.in) {
          node.in.x += dx;
          node.in.y += dy;
        }
        if (node.out) {
          node.out.x += dx;
          node.out.y += dy;
        }
      } else if (kind === 'in' && node.in) {
        node.in.x += dx;
        node.in.y += dy;
      } else if (kind === 'out' && node.out) {
        node.out.x += dx;
        node.out.y += dy;
      }
      updateElementsLive([id], {
        type: 'path',
        nodes,
        pathClosed: closed,
        pathData: nodesToPath(nodes, closed),
      });
      return;
    }

    if (it.mode === 'draw' && it.drawStart) {
      const pt = toDesign(e.clientX, e.clientY);
      const start = it.drawStart;
      setDrawPreview({
        x: Math.min(start.x, pt.x),
        y: Math.min(start.y, pt.y),
        w: Math.abs(pt.x - start.x),
        h: Math.abs(pt.y - start.y),
      });
      return;
    }

    if (it.mode === 'marquee') {
      const pt = toDesign(e.clientX, e.clientY);
      const start = toDesign(it.startX, it.startY);
      const rect = { x: Math.min(start.x, pt.x), y: Math.min(start.y, pt.y), w: Math.abs(pt.x - start.x), h: Math.abs(pt.y - start.y) };
      setMarquee(rect);
      const hits = graphic.elements.filter(
        (el) => el.visible && el.x < rect.x + rect.w && el.x + el.w > rect.x && el.y < rect.y + rect.h && el.y + el.h > rect.y,
      );
      select(hits.map((el) => el.id));
      return;
    }

    if (it.mode === 'rotate') {
      pushHistoryOnce(it);
      const b = it.bbox!;
      const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      const pt = toDesign(e.clientX, e.clientY);
      const angle = Math.atan2(pt.y - center.y, pt.x - center.x);
      let deg = (it.startRotation ?? 0) + ((angle - (it.startAngle ?? 0)) * 180) / Math.PI;
      let snapped = false;
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15;
        snapped = true;
      } else {
        const nearest = Math.round(deg / 90) * 90;
        if (Math.abs(deg - nearest) <= 6) {
          deg = nearest;
          snapped = true;
        }
      }
      const rounded = Math.round(deg * 10) / 10;
      setGuides({ v: [center.x], h: [center.y] });
      setRotateGuide({ cx: center.x, cy: center.y, x: pt.x, y: pt.y, angle: rounded, snapped });
      updateElementsLive(it.origin.map((el) => el.id), { rotation: rounded });
      return;
    }

    if (it.mode === 'resize' && it.bbox) {
      pushHistoryOnce(it);
      const first = it.origin[0];
      if (!first) return;
      const handle = it.handle ?? '';
      const west = handle.includes('w');
      const east = handle.includes('e');
      const north = handle.includes('n');
      const south = handle.includes('s');
      const min = 8;

      let x = first.x;
      let y = first.y;
      let right = first.x + first.w;
      let bottom = first.y + first.h;

      if (east) right = Math.max(x + min, right + dx);
      if (west) x = Math.min(right - min, x + dx);
      if (south) bottom = Math.max(y + min, bottom + dy);
      if (north) y = Math.min(bottom - min, y + dy);

      // Shift on a corner locks the aspect ratio around the opposite corner.
      if (e.shiftKey && handle.length === 2) {
        const ratio = first.w / first.h;
        let nw = right - x;
        let nh = bottom - y;
        if (nw / nh > ratio) nh = nw / ratio;
        else nw = nh * ratio;
        if (west) x = right - nw;
        else right = x + nw;
        if (north) y = bottom - nh;
        else bottom = y + nh;
      }

      const vg: number[] = [];
      const hg: number[] = [];
      const ratioLocked = e.shiftKey && handle.length === 2;
      if (!ratioLocked && !e.altKey) {
        const snap = 5 / zoom;
        const others = graphic.elements.filter((el) => !selectedIds.includes(el.id));
        const vLines = [0, graphic.width / 2, graphic.width, ...others.flatMap((el) => [el.x, el.x + el.w / 2, el.x + el.w])];
        const hLines = [0, graphic.height / 2, graphic.height, ...others.flatMap((el) => [el.y, el.y + el.h / 2, el.y + el.h])];
        const nearest = (lines: number[], value: number) => {
          let best: number | null = null;
          let bestDist = snap;
          for (const line of lines) {
            const dist = Math.abs(line - value);
            if (dist < bestDist) {
              best = line;
              bestDist = dist;
            }
          }
          return best;
        };
        // Only snap the edges that are actually being dragged, so fixed edges stay put.
        if (east) {
          const line = nearest(vLines, right);
          if (line != null && line - x >= min) { right = line; vg.push(line); }
        }
        if (west) {
          const line = nearest(vLines, x);
          if (line != null && right - line >= min) { x = line; vg.push(line); }
        }
        if (south) {
          const line = nearest(hLines, bottom);
          if (line != null && line - y >= min) { bottom = line; hg.push(line); }
        }
        if (north) {
          const line = nearest(hLines, y);
          if (line != null && bottom - line >= min) { y = line; hg.push(line); }
        }
      }

      setGuides({ v: [...new Set(vg)], h: [...new Set(hg)] });
      updateElementsLive([first.id], {
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(Math.max(min, right - x)),
        h: Math.round(Math.max(min, bottom - y)),
      });
      return;
    }

    if (it.mode === 'move' && it.origin.length) {
      pushHistoryOnce(it);
      const first = it.origin[0];
      let moveX = dx;
      let moveY = dy;
      if (!e.altKey) {
        const snap = 6 / zoom;
        const others = graphic.elements.filter((el) => !it.origin.some((o) => o.id === el.id));
        const vLines = [0, graphic.width / 2, graphic.width, ...others.flatMap((el) => [el.x, el.x + el.w / 2, el.x + el.w])];
        const hLines = [0, graphic.height / 2, graphic.height, ...others.flatMap((el) => [el.y, el.y + el.h / 2, el.y + el.h])];
        const edgesX = [first.x + moveX, first.x + first.w / 2 + moveX, first.x + first.w + moveX];
        const edgesY = [first.y + moveY, first.y + first.h / 2 + moveY, first.y + first.h + moveY];
        const vg: number[] = [];
        const hg: number[] = [];
        edgesX.forEach((edge) => {
          const line = vLines.find((l) => Math.abs(l - edge) < snap);
          if (line != null) {
            moveX += line - edge;
            vg.push(line);
          }
        });
        edgesY.forEach((edge) => {
          const line = hLines.find((l) => Math.abs(l - edge) < snap);
          if (line != null) {
            moveY += line - edge;
            hg.push(line);
          }
        });
        setGuides({ v: [...new Set(vg)], h: [...new Set(hg)] });
      }
      it.origin.forEach((el) => {
        updateElementsLive([el.id], { x: Math.round(el.x + moveX), y: Math.round(el.y + moveY) });
      });
    }
  };

  const onPointerUp = (e?: PointerEvent | null) => {
    const it = interaction.current;
    if (e && it?.mode === 'draw' && it.drawStart && isDrawTool(tool)) {
      const pt = toDesign(e.clientX, e.clientY);
      const start = it.drawStart;
      let x = Math.min(start.x, pt.x);
      let y = Math.min(start.y, pt.y);
      let w = Math.abs(pt.x - start.x);
      let h = Math.abs(pt.y - start.y);

      if (w < 8 || h < 8) {
        // A click without a drag drops a sensible default-sized block at the pointer.
        const round = tool === 'circle' || tool === 'diamond' || tool === 'star';
        w = tool === 'text' ? 760 : tool === 'image' ? 400 : round ? 240 : tool === 'ellipse' ? 300 : 300;
        h = tool === 'text' ? 100 : tool === 'image' ? 520 : round ? 240 : tool === 'ellipse' ? 180 : tool === 'arrow' ? 160 : 200;
        x = clamp(start.x - w / 2, 0, Math.max(0, graphic.width - w));
        y = clamp(start.y - h / 2, 0, Math.max(0, graphic.height - h));
      } else {
        x = clamp(x, 0, graphic.width);
        y = clamp(y, 0, graphic.height);
        w = Math.min(w, graphic.width - x);
        h = Math.min(h, graphic.height - y);
      }

      const element =
        tool === 'text'
          ? typeBlock('heading', theme)
          : tool === 'image'
            ? image('Portrait', 0, 0, 0, 0, PORTRAIT_FALLBACK)
            : primitiveBlock(tool, theme);
      addElement({ ...element, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
      setTool('select');
    }
    interaction.current = null;
    setGuides({ v: [], h: [] });
    setMarquee(null);
    setDrawPreview(null);
    setRotateGuide(null);
  };

  onMoveRef.current = onPointerMove;
  onUpRef.current = onPointerUp;

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!interaction.current) return;
      if (e.buttons === 0) {
        onUpRef.current(e);
        return;
      }
      onMoveRef.current(e);
    };
    const up = (e: PointerEvent) => {
      if (interaction.current) onUpRef.current(e);
    };
    const cancel = () => {
      if (interaction.current) onUpRef.current(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
    };
  }, []);

  return (
    <div
      ref={viewportRef}
      className="relative min-h-0 flex-1 select-none overflow-hidden bg-ink-950"
      onDragStart={(e) => e.preventDefault()}
      onDragOver={onInsertDragOver}
      onDragLeave={onInsertDragLeave}
      onDrop={onInsertDrop}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('[data-canvas-bg]') || target.closest('button') || target.closest('input') || target.closest('select') || target.closest('textarea')) return;
        clearSelection();
        setEditingId(null);
        setActiveNode(null);
      }}
    >
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-70" />
      {dropActive && (
        <div className="pointer-events-none absolute inset-3 z-[980] flex items-start justify-center rounded-[10px] border-2 border-dashed border-select/60 bg-select/[0.04]">
          <span className="mt-3 rounded-full border border-select/30 bg-ink-850/95 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-select shadow-sm">
            Drop to add to canvas
          </span>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
        <div
          className="pointer-events-auto relative border border-ink-600/80 shadow-[0_30px_80px_rgba(20,24,33,0.18)]"
          style={{ width: graphic.width * zoom, height: graphic.height * zoom, transform: `translate(${pan.x}px, ${pan.y}px)` }}
        >
          <div
            ref={stageRef}
            data-canvas-bg
            onPointerDown={onPointerDown}
            onDoubleClick={beginShapeEdit}
            onContextMenu={(e) => {
              e.preventDefault();
              const id = findTopLevelId(e.target as HTMLElement);
              if (id) {
                if (!selectedIds.includes(id)) select([id]);
                const rect = viewportRef.current?.getBoundingClientRect();
                setContext({ x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) });
              }
            }}
            className={cn('absolute left-0 top-0 origin-top-left overflow-hidden stage-checker bg-white', showGrid && 'dot-grid')}
            style={{ width: graphic.width, height: graphic.height, transform: `scale(${zoom})`, cursor: tool === 'hand' ? 'grab' : isDrawTool(tool) ? 'crosshair' : 'default' }}
          >
            {showBackdrop && <BroadcastBackdrop />}
            <div className="pointer-events-none absolute inset-0" data-canvas-bg style={{ backgroundImage: showGrid ? 'radial-gradient(rgba(20,24,33,0.10) 1px, transparent 1px)' : 'none', backgroundSize: '24px 24px' }} />
            <GraphicStage
              graphic={graphic}
              data={data}
              time={playhead}
              playing={playing}
              loop={false}
              mode="edit"
              onTime={setPlayhead}
              onComplete={() => setPlaying(false)}
              selectedIds={selectedIds}
              palette={theme.palette}
              soloPreview={soloPreview}
            />

            {showSafeAreas && (
              <div className="pointer-events-none absolute inset-0 z-[800]">
                <div className="absolute border border-dashed border-select/25" style={{ inset: '5%' }} />
                <div className="absolute border border-dashed border-select/15" style={{ inset: '10%' }} />
                <div className="absolute left-1/2 top-0 h-full w-px bg-select/10" />
                <div className="absolute top-1/2 left-0 h-px w-full bg-select/10" />
                <span className="absolute left-[5%] top-[5%] -translate-y-full pb-1 text-[11px] uppercase tracking-[0.1em] text-select/40">Action safe</span>
                <span className="absolute left-[10%] top-[10%] -translate-y-full pb-1 text-[11px] uppercase tracking-[0.1em] text-select/30">Title safe</span>
              </div>
            )}

            {rotateGuide && (
              <svg
                className="pointer-events-none absolute inset-0 z-[855] overflow-visible"
                width="100%"
                height="100%"
                viewBox={`0 0 ${graphic.width} ${graphic.height}`}
              >
                <line
                  x1={rotateGuide.cx}
                  y1={rotateGuide.cy}
                  x2={rotateGuide.x}
                  y2={rotateGuide.y}
                  stroke={rotateGuide.snapped ? '#7af7ff' : '#4cd7ff'}
                  strokeWidth={(rotateGuide.snapped ? 2 : 1) / zoom}
                  strokeDasharray={rotateGuide.snapped ? undefined : `${5 / zoom} ${4 / zoom}`}
                />
                <circle cx={rotateGuide.cx} cy={rotateGuide.cy} r={4 / zoom} fill="#4cd7ff" />
                {rotateGuide.snapped && (
                  <g transform={`translate(${rotateGuide.x} ${rotateGuide.y}) scale(${1 / zoom})`}>
                    <rect x={8} y={-21} width={74} height={18} rx={3} fill="#4cd7ff" />
                    <text x={14} y={-8} fill="#062a33" fontSize={11} fontWeight={700}>
                      SNAP {Math.round(rotateGuide.angle)}°
                    </text>
                  </g>
                )}
              </svg>
            )}

            {guides.v.map((x) => (
              <div key={`v-${x}`} className="pointer-events-none absolute top-0 z-[850] bg-select/70" style={{ left: x, width: 1 / zoom, height: '100%' }} />
            ))}
            {guides.h.map((y) => (
              <div key={`h-${y}`} className="pointer-events-none absolute left-0 z-[850] bg-select/70" style={{ top: y, height: 1 / zoom, width: '100%' }} />
            ))}

            {bbox && !playing && !editingId && (
              <>
                {selected.map((el) => (
                  <div
                    key={el.id}
                    className="pointer-events-none absolute z-[860] border border-select/35"
                    style={{ left: el.x, top: el.y, width: el.w, height: el.h, transform: `rotate(${el.rotation}deg)` }}
                  />
                ))}
                <div
                  className="pointer-events-none absolute z-[870] border border-select"
                  style={{
                    left: bbox.x,
                    top: bbox.y,
                    width: bbox.w,
                    height: bbox.h,
                    borderWidth: 1 / zoom,
                    transform: single ? `rotate(${single.rotation}deg)` : undefined,
                  }}
                >
                  {single && (
                    <>
                      <div
                        data-handle="rotate"
                        className="pointer-events-auto absolute cursor-grab touch-none"
                        style={{ top: -26 / zoom, width: 9 / zoom, height: 9 / zoom, marginLeft: -4.5 / zoom, borderRadius: 999, background: '#dff8ff', border: `${1 / zoom}px solid #4cd7ff`, touchAction: 'none' }}
                      />
                      <div className="pointer-events-none absolute left-1/2 bg-select/70" style={{ top: -18 / zoom, width: 1 / zoom, height: 18 / zoom }} />
                    </>
                  )}
                  {single &&
                    HANDLES.map(([key, ax, ay]) => (
                      <div
                        key={key}
                        data-handle={key}
                        className="pointer-events-auto absolute touch-none"
                        style={{
                          left: `${(ax + 0.5) * 100}%`,
                          top: `${(ay + 0.5) * 100}%`,
                          width: 9 / zoom,
                          height: 9 / zoom,
                          marginLeft: -4.5 / zoom,
                          marginTop: -4.5 / zoom,
                          background: '#dff8ff',
                          border: `${1 / zoom}px solid #4cd7ff`,
                          borderRadius: 2 / zoom,
                          cursor: `${key}-resize`,
                          touchAction: 'none',
                        }}
                      />
                    ))}
                </div>
              </>
            )}

            {selectionLabel && !playing && !editingId && (
              <div
                className="pointer-events-none absolute z-[875] whitespace-nowrap bg-select px-1 py-0.5 text-[11px] font-semibold tabular-nums text-[#062a33]"
                style={{ left: selectionLabel.x, top: selectionLabel.y - 18 / zoom, transform: `scale(${1 / zoom})`, transformOrigin: 'left bottom' }}
              >
                {Math.round(bbox!.w)} × {Math.round(bbox!.h)}
                {single ? `  ·  ${Math.round(single.rotation)}°` : `  ·  ${selected.length} layers`}
              </div>
            )}

            {marquee && (
              <div className="pointer-events-none absolute z-[880] border border-select bg-select/10" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />
            )}
            {drawPreview && (
              <div
                className="pointer-events-none absolute z-[880] border border-dashed border-select bg-select/10"
                style={{ left: drawPreview.x, top: drawPreview.y, width: drawPreview.w, height: drawPreview.h, borderWidth: 1 / zoom }}
              >
                <div
                  className="absolute left-0 top-0 whitespace-nowrap bg-select px-1 py-0.5 text-[11px] font-semibold tabular-nums text-[#062a33]"
                  style={{ transform: `scale(${1 / zoom})`, transformOrigin: 'left top' }}
                >
                  {Math.round(drawPreview.w)} × {Math.round(drawPreview.h)}
                </div>
              </div>
            )}

            {editingEl && editingOutline && !playing && (
              <div
                data-shape-overlay
                className="pointer-events-none absolute z-[900]"
                style={{
                  left: editingEl.x,
                  top: editingEl.y,
                  width: editingEl.w,
                  height: editingEl.h,
                  transform: `rotate(${editingEl.rotation}deg)`,
                  transformOrigin: 'center',
                }}
              >
                <svg className="absolute inset-0 overflow-visible" width="100%" height="100%" viewBox={`0 0 ${editingEl.w} ${editingEl.h}`}>
                  <path
                    d={nodesToPath(editingOutline.nodes, editingOutline.closed)}
                    fill="none"
                    stroke="#4cd7ff"
                    strokeWidth={1.25}
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="5 4"
                  />
                  {activeHandles && activeShapeNode && (
                    <>
                      <line
                        x1={activeShapeNode.x}
                        y1={activeShapeNode.y}
                        x2={activeHandles.in.x}
                        y2={activeHandles.in.y}
                        stroke="#4cd7ff"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                        strokeDasharray={activeHandles.hasIn ? undefined : '3 3'}
                        opacity={activeHandles.hasIn ? 0.75 : 0.4}
                      />
                      <line
                        x1={activeShapeNode.x}
                        y1={activeShapeNode.y}
                        x2={activeHandles.out.x}
                        y2={activeHandles.out.y}
                        stroke="#4cd7ff"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                        strokeDasharray={activeHandles.hasOut ? undefined : '3 3'}
                        opacity={activeHandles.hasOut ? 0.75 : 0.4}
                      />
                    </>
                  )}
                </svg>

                {activeHandles && (
                  <>
                    <div
                      data-shape-handle="in"
                      title="Drag to bend the incoming line"
                      onPointerDown={(e) => beginNodeDrag(e, 'in', activeNode!)}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="pointer-events-auto absolute rounded-full"
                      style={{
                        left: activeHandles.in.x,
                        top: activeHandles.in.y,
                        width: 8 / zoom,
                        height: 8 / zoom,
                        marginLeft: -4 / zoom,
                        marginTop: -4 / zoom,
                        background: activeHandles.hasIn ? '#4cd7ff' : '#ffffff',
                        border: `${1.5 / zoom}px solid #4cd7ff`,
                        cursor: 'crosshair',
                      }}
                    />
                    <div
                      data-shape-handle="out"
                      title="Drag to bend the outgoing line"
                      onPointerDown={(e) => beginNodeDrag(e, 'out', activeNode!)}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="pointer-events-auto absolute rounded-full"
                      style={{
                        left: activeHandles.out.x,
                        top: activeHandles.out.y,
                        width: 8 / zoom,
                        height: 8 / zoom,
                        marginLeft: -4 / zoom,
                        marginTop: -4 / zoom,
                        background: activeHandles.hasOut ? '#4cd7ff' : '#ffffff',
                        border: `${1.5 / zoom}px solid #4cd7ff`,
                        cursor: 'crosshair',
                      }}
                    />
                  </>
                )}

                {editingOutline.nodes.map((node, index) => (
                  <div
                    key={index}
                    data-shape-node
                    onPointerDown={(e) => beginNodeDrag(e, 'anchor', index)}
                    onDoubleClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto absolute rounded-full"
                    style={{
                      left: node.x,
                      top: node.y,
                      width: 9 / zoom,
                      height: 9 / zoom,
                      marginLeft: -4.5 / zoom,
                      marginTop: -4.5 / zoom,
                      background: activeNode === index ? '#4cd7ff' : '#ffffff',
                      border: `${1.5 / zoom}px solid ${activeNode === index ? '#062a33' : '#4cd7ff'}`,
                      boxShadow: '0 1px 3px rgba(6, 42, 51, 0.25)',
                      cursor: 'grab',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="absolute right-3 top-3 flex flex-col items-center gap-0.5 rounded-[6px] border border-ink-700 bg-ink-850/95 p-1 shadow-[0_10px_28px_rgba(20,24,33,0.12)]">
        <IconButton label="Select (V)" active={tool === 'select'} onClick={() => setTool('select')}>
          <MousePointer2 className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton label="Hand (H) · drag to pan" active={tool === 'hand'} onClick={() => setTool('hand')}>
          <Hand className="h-3.5 w-3.5" />
        </IconButton>
        <div className="my-1 h-px w-4 bg-ink-700" />
        <IconButton label="Draw text box" active={tool === 'text'} onClick={() => setTool('text')}>
          <Type className="h-3.5 w-3.5" />
        </IconButton>
        <div ref={shapeMenuRef} className="relative">
          <IconButton label="Shapes" active={isShapeTool(tool)} onClick={() => setShapesOpen((v) => !v)}>
            <ActiveShapeIcon className="h-3.5 w-3.5" />
          </IconButton>
          {shapesOpen && (
            <div className="absolute right-[calc(100%+8px)] top-0 z-[940] w-[188px] rounded-[6px] border border-ink-600 bg-ink-850 p-2 shadow-[0_18px_50px_rgba(20,24,33,0.3)]">
              <p className="mb-1.5 px-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Shapes</p>
              <div className="grid grid-cols-4 gap-1">
                {SHAPE_TOOLS.map((shape) => {
                  const Icon = shape.icon;
                  const active = tool === shape.tool;
                  return (
                    <button
                      key={shape.tool}
                      title={shape.label}
                      onClick={() => {
                        setTool(shape.tool);
                        setShapesOpen(false);
                        setEditingId(null);
                        setActiveNode(null);
                      }}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-[4px] border px-1 py-1.5 text-[9px] transition-colors',
                        active ? 'border-select/50 bg-select/10 text-paper' : 'border-transparent text-muted hover:border-ink-600 hover:bg-ink-800 hover:text-paper',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="w-full truncate text-center">{shape.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[9px] leading-snug text-muted">Pick a shape, then drag on the canvas.</p>
            </div>
          )}
        </div>
        <IconButton label="Draw image frame" active={tool === 'image'} onClick={() => setTool('image')}>
          <ImageIcon className="h-3.5 w-3.5" />
        </IconButton>
        <div className="my-1 h-px w-4 bg-ink-700" />
        <IconButton label="Toggle grid" active={showGrid} onClick={toggleGrid}>
          <Grid3x3 className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton label="Toggle safe areas" active={showSafeAreas} onClick={toggleSafeAreas}>
          <Scan className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton label="Toggle broadcast backdrop" active={showBackdrop} onClick={() => setShowBackdrop((v) => !v)}>
          <Frame className="h-3.5 w-3.5" />
        </IconButton>
      </div>

      {editingEl && (
        <div className="absolute left-1/2 top-3 z-[920] flex -translate-x-1/2 items-center gap-0.5 rounded-[6px] border border-ink-700 bg-ink-850/95 px-1.5 py-1 shadow-[0_10px_28px_rgba(20,24,33,0.12)]">
          <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Symmetry</span>
          <div className="mx-0.5 h-3 w-px bg-ink-700" />
          {SYMMETRY_ACTIONS.map((action) => (
            <button
              key={action.direction}
              title={action.title}
              onClick={() => applySymmetry(action.direction)}
              className="rounded-[4px] px-1.5 py-1 text-[10.5px] text-muted transition-colors hover:bg-ink-750 hover:text-paper"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-[6px] border border-ink-700 bg-ink-850/95 px-2 py-1 shadow-[0_10px_28px_rgba(20,24,33,0.12)]">
        <span className="text-[11px] tabular-nums text-muted">
          {selected.length ? `${selected.length} selected` : `${graphic.elements.length} layers`}
        </span>
        <div className="h-3 w-px bg-ink-700" />
        <IconButton label="Zoom out" size="xs" onClick={() => setZoom(zoom - 0.05)}>
          <ZoomOut className="h-3 w-3" />
        </IconButton>
        <span className="w-10 text-center text-[11px] tabular-nums text-paper">{Math.round(zoom * 100)}%</span>
        <IconButton label="Zoom in" size="xs" onClick={() => setZoom(zoom + 0.05)}>
          <ZoomIn className="h-3 w-3" />
        </IconButton>
        <IconButton label="Fit to view" size="xs" onClick={fit}>
          <Maximize className="h-3 w-3" />
        </IconButton>
      </div>

      {editingEl && (
        <div className="absolute bottom-3 left-1/2 z-[920] flex -translate-x-1/2 items-center gap-2 rounded-[6px] border border-select/40 bg-ink-850/95 px-2.5 py-1 text-[11px] text-paper shadow-[0_10px_28px_rgba(20,24,33,0.12)]">
          <span className="h-1.5 w-1.5 rounded-full bg-select" />
          <span>Shape edit · drag anchors, bend lines with the round handles</span>
          <span className="text-muted">{editingOutline?.nodes.length ?? 0} points</span>
          <button
            onClick={() => {
              setEditingId(null);
              setActiveNode(null);
            }}
            className="ml-1 rounded-[4px] border border-ink-600 px-1.5 py-0.5 text-[10px] font-medium text-muted transition-colors hover:border-ink-500 hover:text-paper"
          >
            Done
          </button>
        </div>
      )}

      {context && (
        <div
          className="absolute z-[950] min-w-[190px] overflow-hidden rounded-[6px] border border-ink-600 bg-ink-850 py-1 shadow-[0_18px_50px_rgba(20,24,33,0.18)]"
          style={{ left: context.x, top: context.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {[
            {
              label: 'Rename',
              icon: Pencil,
              run: () => {
                const state = useEditor.getState();
                const id = state.selectedIds[0];
                if (!id) return;
                store().select([id]);
                requestAnimationFrame(() => {
                  const input = document.querySelector<HTMLInputElement>('[data-layer-name-input]');
                  input?.focus();
                  input?.select();
                });
              },
              key: 'F2',
            },
            { label: 'Duplicate', icon: Copy, run: () => store().duplicateSelected(), key: 'Ctrl D' },
            { label: 'Copy style', icon: Copy, run: () => store().copyStyle(), key: 'Alt C' },
            { label: 'Paste style', icon: Copy, run: () => store().pasteStyle(), key: 'Alt V' },
            { label: 'Group', icon: Group, run: () => store().groupSelected(), key: 'Ctrl G' },
            { label: 'Ungroup', icon: Ungroup, run: () => store().ungroupSelected(), key: 'Ctrl ⇧ G' },
            { label: 'Lock / unlock', icon: Lock, run: () => { const el = useEditor.getState().theme?.graphics.flatMap((g) => g.elements).find((e) => e.id === useEditor.getState().selectedIds[0]); if (el) store().toggleLock(el.id); }, key: '' },
            { label: 'Hide / show', icon: EyeOff, run: () => { const el = useEditor.getState().theme?.graphics.flatMap((g) => g.elements).find((e) => e.id === useEditor.getState().selectedIds[0]); if (el) store().toggleVisibility(el.id); }, key: '' },
            { label: 'Delete', icon: Trash2, run: () => store().deleteSelected(), key: 'Del', danger: true },
          ].map((item) => (
            <button
              key={item.label}
              onClick={() => {
                item.run();
                setContext(null);
              }}
              className={cn('flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] hover:bg-ink-700', item.danger ? 'text-[#b42318]' : 'text-paper')}
            >
              <item.icon className="h-3.5 w-3.5 text-muted" />
              <span className="flex-1">{item.label}</span>
              <span className="text-[11px] text-muted">{item.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function store() {
  return useEditor.getState();
}
