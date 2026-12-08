import type { SceneElement, ShapeNode } from './types';

/**
 * Editable vector outlines for primitive layers.
 *
 * Primitive shapes are rendered with CSS, so they have no points to grab. When
 * the user double-clicks one in the studio we derive an equivalent node list
 * (in the layer's local 0..w / 0..h space), let them drag anchors and bezier
 * handles, and then persist the result as an SVG path on the layer.
 */

const KAPPA = 0.5522847498307936;

export interface ShapeOutline {
  nodes: ShapeNode[];
  closed: boolean;
}

const round = (n: number) => Math.round(n * 100) / 100;

const cloneNode = (node: ShapeNode): ShapeNode => ({
  x: node.x,
  y: node.y,
  ...(node.in ? { in: { ...node.in } } : {}),
  ...(node.out ? { out: { ...node.out } } : {}),
});

/** Scales anchors and handles so a path follows its layer bounding box. */
export function scaleOutline(nodes: ShapeNode[], sx: number, sy: number): ShapeNode[] {
  const scalePoint = (point: { x: number; y: number }) => ({ x: point.x * sx, y: point.y * sy });
  return nodes.map((node) => ({
    x: node.x * sx,
    y: node.y * sy,
    ...(node.in ? { in: scalePoint(node.in) } : {}),
    ...(node.out ? { out: scalePoint(node.out) } : {}),
  }));
}

export interface NodeHandles {
  in: Pt;
  out: Pt;
  hasIn: boolean;
  hasOut: boolean;
}

export type MirrorDirection = 'top' | 'bottom' | 'left' | 'right';

/**
 * Copies one half of an outline onto the other half, reflecting anchors and
 * bezier handles across the mid-line. Direction names the source half:
 * `top` copies the top half down, `left` copies the left half across, etc.
 */
export function mirrorHalf(nodes: ShapeNode[], direction: MirrorDirection): ShapeNode[] {
  if (nodes.length < 3) return nodes.map(cloneNode);
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const verticalAxis = direction === 'top' || direction === 'bottom';
  const epsilon = 0.01;

  const reflect = (point: Pt): Pt =>
    verticalAxis ? { x: point.x, y: 2 * cy - point.y } : { x: 2 * cx - point.x, y: point.y };

  const source: number[] = [];
  const targets: number[] = [];
  nodes.forEach((node, index) => {
    const side = verticalAxis ? node.y - cy : node.x - cx;
    const positive = direction === 'bottom' || direction === 'right';
    if (positive ? side > epsilon : side < -epsilon) source.push(index);
    else if (positive ? side < -epsilon : side > epsilon) targets.push(index);
  });
  if (!source.length || !targets.length) return nodes.map(cloneNode);

  const result = nodes.map(cloneNode);
  const used = new Set<number>();
  source.forEach((sourceIndex) => {
    const node = nodes[sourceIndex];
    const mirrored = reflect(node);
    let best = -1;
    let bestDistance = Infinity;
    targets.forEach((targetIndex) => {
      if (used.has(targetIndex)) return;
      const candidate = nodes[targetIndex];
      const distance = Math.hypot(candidate.x - mirrored.x, candidate.y - mirrored.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = targetIndex;
      }
    });
    if (best < 0) return;
    used.add(best);
    result[best] = {
      x: mirrored.x,
      y: mirrored.y,
      ...(node.out ? { in: reflect(node.out) } : {}),
      ...(node.in ? { out: reflect(node.in) } : {}),
    };
  });
  return result;
}

/**
 * Returns the incoming/outgoing bezier handles for a node. Straight corners do
 * not store handles, so we synthesise ghost handles one third of the way along
 * the adjacent segments. Dragging a ghost turns the corner into a curve without
 * changing the shape until the pointer actually moves.
 */
export function handlesForNode(nodes: ShapeNode[], index: number, closed: boolean): NodeHandles | null {
  const node = nodes[index];
  if (!node) return null;
  const hasPrev = closed || index > 0;
  const hasNext = closed || index < nodes.length - 1;
  const prev = hasPrev ? nodes[(index - 1 + nodes.length) % nodes.length] : null;
  const next = hasNext ? nodes[(index + 1) % nodes.length] : null;
  const inPoint = node.in ?? (prev ? { x: node.x + (prev.x - node.x) / 3, y: node.y + (prev.y - node.y) / 3 } : { x: node.x, y: node.y });
  const outPoint = node.out ?? (next ? { x: node.x + (next.x - node.x) / 3, y: node.y + (next.y - node.y) / 3 } : { x: node.x, y: node.y });
  return { in: inPoint, out: outPoint, hasIn: !!node.in, hasOut: !!node.out };
}

export function nodesToPath(nodes: ShapeNode[], closed: boolean): string {
  if (!nodes.length) return '';
  const parts = [`M ${round(nodes[0].x)} ${round(nodes[0].y)}`];
  const segments = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segments; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    if (a.out || b.in) {
      const c1 = a.out ?? { x: a.x, y: a.y };
      const c2 = b.in ?? { x: b.x, y: b.y };
      parts.push(`C ${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(b.x)} ${round(b.y)}`);
    } else {
      parts.push(`L ${round(b.x)} ${round(b.y)}`);
    }
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

function ellipseNodes(w: number, h: number): ShapeNode[] {
  const cx = w / 2;
  const cy = h / 2;
  const kx = cx * KAPPA;
  const ky = cy * KAPPA;
  return [
    { x: cx, y: 0, in: { x: cx - kx, y: 0 }, out: { x: cx + kx, y: 0 } },
    { x: w, y: cy, in: { x: w, y: cy - ky }, out: { x: w, y: cy + ky } },
    { x: cx, y: h, in: { x: cx + kx, y: h }, out: { x: cx - kx, y: h } },
    { x: 0, y: cy, in: { x: 0, y: cy + ky }, out: { x: 0, y: cy - ky } },
  ];
}

function polygonNodes(w: number, h: number): ShapeNode[] {
  return [
    [0.5, 0],
    [1, 0.38],
    [0.82, 1],
    [0.18, 1],
    [0, 0.38],
  ].map(([px, py]) => ({ x: px * w, y: py * h }));
}

export function outlineForElement(el: SceneElement): ShapeOutline | null {
  if (el.nodes && el.nodes.length >= 2) {
    return { nodes: el.nodes.map(cloneNode), closed: el.pathClosed ?? true };
  }
  switch (el.type) {
    case 'rect':
      return {
        nodes: [
          { x: 0, y: 0 },
          { x: el.w, y: 0 },
          { x: el.w, y: el.h },
          { x: 0, y: el.h },
        ],
        closed: true,
      };
    case 'circle':
    case 'ellipse':
      return { nodes: ellipseNodes(el.w, el.h), closed: true };
    case 'triangle':
      return {
        nodes: [
          { x: el.w / 2, y: 0 },
          { x: el.w, y: el.h },
          { x: 0, y: el.h },
        ],
        closed: true,
      };
    case 'polygon':
      return { nodes: polygonNodes(el.w, el.h), closed: true };
    case 'line':
      return {
        nodes: [
          { x: 0, y: el.h / 2 },
          { x: el.w, y: el.h / 2 },
        ],
        closed: false,
      };
    case 'path':
    case 'svg':
      return parseSvgPath(el.pathData ?? '');
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* SVG path -> editable nodes                                          */
/* ------------------------------------------------------------------ */

type Pt = { x: number; y: number };

function tokenize(pathData: string): (string | number)[] | null {
  const tokens: (string | number)[] = [];
  const re = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(pathData))) {
    if (match[1]) tokens.push(match[1]);
    else tokens.push(parseFloat(match[2]));
  }
  return tokens.length ? tokens : null;
}

/**
 * Parses the common absolute/relative path commands into editable nodes.
 * Multiple sub-paths and uncommon commands (A, arcs) are intentionally
 * rejected so we never silently destroy a hand-authored vector.
 */
export function parseSvgPath(pathData: string): ShapeOutline | null {
  const tokens = tokenize(pathData);
  if (!tokens) return null;

  const nodes: ShapeNode[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = { x: 0, y: 0 };
  let lastCubic: Pt | null = null;
  let lastQuad: Pt | null = null;
  let prevCmd = '';
  let closed = false;
  let finished = false;

  const num = (): number => {
    const value = tokens[i];
    if (typeof value !== 'number') throw new Error('Expected a number');
    i += 1;
    return value;
  };

  const add = (point: Pt, incoming?: Pt) => {
    nodes.push({ x: point.x, y: point.y, ...(incoming ? { in: { x: incoming.x, y: incoming.y } } : {}) });
    cur = point;
  };

  try {
    while (i < tokens.length) {
      const token = tokens[i];
      if (typeof token === 'string') {
        cmd = token;
        i += 1;
        if (/^[zZ]$/.test(cmd)) {
          closed = true;
          finished = true;
          continue;
        }
      } else if (!cmd) {
        return null;
      }
      if (finished) return null;

      const relative = cmd === cmd.toLowerCase();
      const command = cmd.toUpperCase();

      if (command === 'M') {
        if (nodes.length) return null;
        let x = num();
        let y = num();
        if (relative) {
          x += cur.x;
          y += cur.y;
        }
        add({ x, y });
        cmd = relative ? 'l' : 'L';
        lastCubic = null;
        lastQuad = null;
        prevCmd = 'M';
      } else if (command === 'L') {
        let x = num();
        let y = num();
        if (relative) {
          x += cur.x;
          y += cur.y;
        }
        add({ x, y });
        lastCubic = null;
        lastQuad = null;
        prevCmd = 'L';
      } else if (command === 'H') {
        let x = num();
        if (relative) x += cur.x;
        add({ x, y: cur.y });
        lastCubic = null;
        lastQuad = null;
        prevCmd = 'H';
      } else if (command === 'V') {
        let y = num();
        if (relative) y += cur.y;
        add({ x: cur.x, y });
        lastCubic = null;
        lastQuad = null;
        prevCmd = 'V';
      } else if (command === 'C') {
        let c1x = num();
        let c1y = num();
        let c2x = num();
        let c2y = num();
        let x = num();
        let y = num();
        if (relative) {
          c1x += cur.x;
          c1y += cur.y;
          c2x += cur.x;
          c2y += cur.y;
          x += cur.x;
          y += cur.y;
        }
        nodes[nodes.length - 1].out = { x: c1x, y: c1y };
        add({ x, y }, { x: c2x, y: c2y });
        lastCubic = { x: c2x, y: c2y };
        lastQuad = null;
        prevCmd = 'C';
      } else if (command === 'S') {
        let c2x = num();
        let c2y = num();
        let x = num();
        let y = num();
        if (relative) {
          c2x += cur.x;
          c2y += cur.y;
          x += cur.x;
          y += cur.y;
        }
        const c1 = (prevCmd === 'C' || prevCmd === 'S') && lastCubic
          ? { x: 2 * cur.x - lastCubic.x, y: 2 * cur.y - lastCubic.y }
          : { x: cur.x, y: cur.y };
        nodes[nodes.length - 1].out = c1;
        add({ x, y }, { x: c2x, y: c2y });
        lastCubic = { x: c2x, y: c2y };
        lastQuad = null;
        prevCmd = 'S';
      } else if (command === 'Q') {
        let qx = num();
        let qy = num();
        let x = num();
        let y = num();
        if (relative) {
          qx += cur.x;
          qy += cur.y;
          x += cur.x;
          y += cur.y;
        }
        nodes[nodes.length - 1].out = { x: cur.x + (2 / 3) * (qx - cur.x), y: cur.y + (2 / 3) * (qy - cur.y) };
        add({ x, y }, { x: x + (2 / 3) * (qx - x), y: y + (2 / 3) * (qy - y) });
        lastQuad = { x: qx, y: qy };
        lastCubic = null;
        prevCmd = 'Q';
      } else if (command === 'T') {
        let x = num();
        let y = num();
        if (relative) {
          x += cur.x;
          y += cur.y;
        }
        const q: Pt = (prevCmd === 'Q' || prevCmd === 'T') && lastQuad
          ? { x: 2 * cur.x - lastQuad.x, y: 2 * cur.y - lastQuad.y }
          : { x: cur.x, y: cur.y };
        nodes[nodes.length - 1].out = { x: cur.x + (2 / 3) * (q.x - cur.x), y: cur.y + (2 / 3) * (q.y - cur.y) };
        add({ x, y }, { x: x + (2 / 3) * (q.x - x), y: y + (2 / 3) * (q.y - y) });
        lastQuad = q;
        lastCubic = null;
        prevCmd = 'T';
      } else {
        return null;
      }
    }
  } catch {
    return null;
  }

  if (nodes.length < 2) return null;
  return { nodes, closed };
}
