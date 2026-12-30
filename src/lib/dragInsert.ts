import type { DragEvent } from 'react';
import type { SceneElement, Theme } from '@/domain/types';
import { BLOCKS, primitiveBlock, typeBlock } from '@/domain/components';
import { image } from '@/domain/scene';
import { getStoredJSON, uid } from '@/lib/utils';

/** Custom MIME so only studio sidebar items are accepted by the canvas drop target. */
export const INSERT_MIME = 'application/x-cms-insert';
export const SAVED_COMPONENTS_KEY = 'cms:saved-components';

export type PrimitiveKind = 'rect' | 'circle' | 'ellipse' | 'triangle' | 'polygon' | 'line';
export type TypeBlockKind = 'heading' | 'numeral' | 'label' | 'paragraph';

export type InsertPayload =
  | { kind: 'block'; id: string }
  | { kind: 'primitive'; id: PrimitiveKind }
  | { kind: 'type'; id: TypeBlockKind }
  | { kind: 'asset'; id: string; name: string; src: string; portrait?: boolean }
  | { kind: 'component'; id: string };

interface StoredComponent {
  id: string;
  name: string;
  element: SceneElement;
  createdAt: string;
}

export function writeInsertPayload(event: DragEvent, payload: InsertPayload) {
  event.dataTransfer.setData(INSERT_MIME, JSON.stringify(payload));
  event.dataTransfer.setData('text/plain', `${payload.kind}:${payload.id}`);
  event.dataTransfer.effectAllowed = 'copy';
}

export function hasInsertPayload(event: DragEvent): boolean {
  const types = Array.from(event.dataTransfer.types);
  return types.includes(INSERT_MIME);
}

export function readInsertPayload(event: DragEvent): InsertPayload | null {
  try {
    const raw = event.dataTransfer.getData(INSERT_MIME);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InsertPayload;
    if (!parsed || typeof parsed !== 'object' || !('kind' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function regenerateIds(el: SceneElement): SceneElement {
  const next = structuredClone(el);
  next.id = uid('el');
  if (next.children) next.children = next.children.map(regenerateIds);
  next.locked = false;
  return next;
}

/** Build a fresh editable element from a sidebar drag payload. */
export function buildInsertElement(payload: InsertPayload, theme: Theme): SceneElement | null {
  switch (payload.kind) {
    case 'block': {
      const block = BLOCKS.find((b) => b.id === payload.id);
      if (!block) return null;
      const el = block.build(theme);
      el.id = uid('el');
      return el;
    }
    case 'primitive': {
      const el = primitiveBlock(payload.id, theme);
      el.id = uid('el');
      return el;
    }
    case 'type': {
      const el = typeBlock(payload.id, theme);
      el.id = uid('el');
      return el;
    }
    case 'asset': {
      const el = image(
        payload.name,
        0,
        0,
        payload.portrait ? 400 : 560,
        payload.portrait ? 520 : 360,
        payload.src,
        { role: 'asset' },
      );
      el.id = uid('el');
      return el;
    }
    case 'component': {
      const saved = getStoredJSON<StoredComponent[]>(SAVED_COMPONENTS_KEY, []);
      const entry = saved.find((c) => c.id === payload.id);
      if (!entry) return null;
      return regenerateIds(entry.element);
    }
    default:
      return null;
  }
}

/** Centre an element on a design-space point, keeping it inside the canvas bounds. */
export function centreElementAt(
  el: SceneElement,
  point: { x: number; y: number },
  canvas: { width: number; height: number },
): SceneElement {
  const x = Math.min(Math.max(0, point.x - el.w / 2), Math.max(0, canvas.width - el.w));
  const y = Math.min(Math.max(0, point.y - el.h / 2), Math.max(0, canvas.height - el.h));
  return { ...el, x: Math.round(x), y: Math.round(y) };
}
