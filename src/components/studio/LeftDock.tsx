import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Folder,
  Frame,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  Minus,
  PenTool,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shapes,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Type,
  Unlock,
  Upload,
  Wand2,
} from 'lucide-react';
import type { Graphic, GraphicKey, SceneElement, Theme, UserTemplate } from '@/domain/types';
import { groupForGraphic } from '@/domain/broadcast';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from '@/domain/types';
import { BLOCKS, primitiveBlock, typeBlock } from '@/domain/components';
import { ANIMATION_PRESETS, LOOP_PRESETS } from '@/domain/animations';
import { buildGraphic } from '@/domain/graphics';
import { normalizeGraphicKey, useEditor } from '@/store/editorStore';
import { writeInsertPayload, type PrimitiveKind, type TypeBlockKind } from '@/lib/dragInsert';
import { useBootstrap } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { cn, getStoredJSON, setStoredJSON, uid } from '@/lib/utils';
import { Button, Field, Input, Modal, Select, toast } from '@/components/ui';
import { image, rect, solid } from '@/domain/scene';

type DockTab = 'layers' | 'components' | 'assets' | 'motion' | 'templates';

interface SavedComponent {
  id: string;
  name: string;
  element: SceneElement;
  createdAt: string;
}

function regenerateIds(el: SceneElement): SceneElement {
  const next = structuredClone(el);
  next.id = uid('el');
  if (next.children) next.children = next.children.map(regenerateIds);
  next.locked = false;
  return next;
}

const iconFor = (el: SceneElement) => {
  switch (el.type) {
    case 'text':
      return Type;
    case 'circle':
    case 'ellipse':
      return Circle;
    case 'triangle':
      return Triangle;
    case 'image':
      return ImageIcon;
    case 'path':
    case 'svg':
      return PenTool;
    case 'line':
      return Minus;
    case 'group':
      return Folder;
    case 'this-over':
      return Activity;
    default:
      return Square;
  }
};

export function LeftDock({ theme, graphicKey }: { theme: Theme; graphicKey: string }) {
  const [tab, setTab] = useState<DockTab>('layers');
  const [query, setQuery] = useState('');
  const [expandedLayers, setExpandedLayers] = useState<Record<string, boolean>>({});
  const [dropTarget, setDropTarget] = useState<{ id: string; mode: 'inside' | 'before' | 'after' } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [savedName, setSavedName] = useState('');
  const [savedComponents, setSavedComponents] = useState<SavedComponent[]>(() => getStoredJSON<SavedComponent[]>('cms:saved-components', []));
  const [templateOpen, setTemplateOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateKey, setNewTemplateKey] = useState('');
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState('Custom');
  const [renamingGraphic, setRenamingGraphic] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ key: string; name: string } | null>(null);
  const renameDoneRef = useRef(false);
  const dragId = useRef<string | null>(null);
  const { data } = useBootstrap();
  const qc = useQueryClient();
  const uploadRef = useRef<HTMLInputElement>(null);

  const graphic = theme.graphics.find((g) => g.key === graphicKey) ?? theme.graphics[0];
  const selectedIds = useEditor((s) => s.selectedIds);
  const select = useEditor((s) => s.select);
  const addElement = useEditor((s) => s.addElement);
  const toggleVisibility = useEditor((s) => s.toggleVisibility);
  const toggleLock = useEditor((s) => s.toggleLock);
  const deleteSelected = useEditor((s) => s.deleteSelected);
  const duplicateSelected = useEditor((s) => s.duplicateSelected);
  const groupSelected = useEditor((s) => s.groupSelected);
  const ungroupSelected = useEditor((s) => s.ungroupSelected);
  const moveElement = useEditor((s) => s.moveElement);
  const nudgeLayer = useEditor((s) => s.nudgeLayer);
  const updateElement = useEditor((s) => s.updateElement);
  const updateElements = useEditor((s) => s.updateElements);
  const studioMode = useEditor((s) => s.studioMode);

  useEffect(() => {
    if (studioMode === 'simple' && tab === 'motion') setTab('layers');
  }, [studioMode, tab]);

  const applyBrandColor = (color: string) => {
    if (!selectedIds.length || !graphic) return;
    const findEl = (els: SceneElement[], id: string): SceneElement | undefined => {
      for (const el of els) {
        if (el.id === id) return el;
        if (el.children?.length) {
          const hit = findEl(el.children, id);
          if (hit) return hit;
        }
      }
      return undefined;
    };
    const picked = selectedIds
      .map((id) => findEl(graphic.elements, id))
      .filter((el): el is SceneElement => !!el);
    if (!picked.length) return;
    const hasText = picked.some((el) => el.type === 'text');
    const hasShape = picked.some((el) => el.type !== 'text');
    updateElements(selectedIds, {
      style: {
        ...(hasText ? { color } : {}),
        ...(hasShape ? { fill: solid(color) } : {}),
      },
    });
    toast('Brand colour applied', `${picked.length} layer${picked.length > 1 ? 's' : ''} updated.`, 'ok');
  };
  const applyAnimationPreset = useEditor((s) => s.applyAnimationPreset);
  const setElementLoop = useEditor((s) => s.setElementLoop);
  const renameGraphic = useEditor((s) => s.renameGraphic);
  const removeTracks = useEditor((s) => s.removeTracks);
  const upsertGraphic = useEditor((s) => s.upsertGraphic);
  const removeGraphic = useEditor((s) => s.removeGraphic);
  const setActiveGraphic = useEditor((s) => s.setActiveGraphic);

  const layers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hasMatch = (elements: SceneElement[]): boolean =>
      elements.some((el) => el.name.toLowerCase().includes(q) || (el.children?.length ? hasMatch(el.children) : false));
    const rows: Array<{ el: SceneElement; depth: number }> = [];
    const walk = (elements: SceneElement[], depth: number) => {
      for (const el of [...elements].reverse()) {
        if (q && !el.name.toLowerCase().includes(q) && !(el.children?.length && hasMatch(el.children))) continue;
        rows.push({ el, depth });
        // Groups stay collapsed by default (including newly created ones); expand with the chevron or search.
        if (el.type === 'group' && el.children?.length && (expandedLayers[el.id] || !!q)) {
          walk(el.children, depth + 1);
        }
      }
    };
    walk(graphic?.elements ?? [], 0);
    return rows;
  }, [graphic?.elements, query, expandedLayers]);

  const totalLayers = useMemo(() => {
    const count = (elements: SceneElement[]): number =>
      elements.reduce((sum, el) => sum + 1 + (el.children?.length ? count(el.children) : 0), 0);
    return count(graphic?.elements ?? []);
  }, [graphic?.elements]);

  const beginGraphicRename = (key: string, name: string) => {
    renameDoneRef.current = false;
    setRenamingGraphic(key);
    setRenameDraft(name);
  };

  const finishGraphicRename = (cancel = false) => {
    if (renameDoneRef.current) return;
    renameDoneRef.current = true;
    const name = renameDraft.trim();
    if (!cancel && renamingGraphic && name) {
      renameGraphic(renamingGraphic, name);
      toast('Template renamed', name);
    }
    setRenamingGraphic(null);
  };

  const confirmDeleteTemplate = () => {
    if (!deleteTarget) return;
    if ((theme?.graphics.length ?? 0) <= 1) {
      toast('Cannot delete', 'A theme needs at least one graphic.', 'error');
      setDeleteTarget(null);
      return;
    }
    removeGraphic(deleteTarget.key);
    toast('Template removed', deleteTarget.name);
    setDeleteTarget(null);
  };

  const addBlock = (id: string) => {
    const block = BLOCKS.find((b) => b.id === id);
    if (block) {
      const el = block.build(theme);
      el.id = uid('el');
      addElement(el);
      toast(`${block.name} added`, 'Named layers are ready in the inspector.');
    }
  };

  const addThisOver = () => {
    addElement({
      id: uid('el'),
      name: 'This over',
      type: 'this-over',
      x: Math.max(24, (graphic?.width ?? 1920) - 360),
      y: Math.max(24, (graphic?.height ?? 1080) - 68),
      w: 170,
      h: 28,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      style: {},
      over: { max: 6, size: 18, gap: 7, align: 'right', showLabel: false, label: 'THIS OVER' },
    });
    toast('This over added', 'Place it under the bowler. Live balls fill it in CrikApp and OBS.');
  };

  const cloneAsTemplate = (source: Graphic, suffix?: string) => {
    const clone = structuredClone(source);
    const slug = source.key.replace(/[^a-z0-9]+/gi, '-').slice(0, 22);
    clone.id = uid('graphic');
    clone.key = `custom-${slug}-${Date.now().toString(36)}`;
    clone.name = `${source.name}${suffix ? ` · ${suffix}` : ' copy'}`;
    upsertGraphic(clone);
    setTemplateOpen(false);
    toast('Template added', `${clone.name} is now part of this theme.`, 'ok');
    return clone;
  };

  const addNamedTemplate = async () => {
    const name = newTemplateName.trim();
    if (!name) return;
    const requested = normalizeGraphicKey(newTemplateKey);
    const key = requested || `custom-${Date.now().toString(36)}`;
    if (theme.graphics.some((g) => g.key === key)) {
      toast('Template ID already used', `Another graphic already uses “${key}”.`, 'error');
      return;
    }
    const blank: Graphic = {
      id: `graphic-${key}`,
      key,
      name,
      category: 'Custom',
      width: 1920,
      height: 1080,
      background: null,
      elements: [rect('Background', 0, 0, 1920, 1080, solid(theme.palette.bg), { locked: true })],
      animations: [],
      duration: 4,
      fps: 60,
      preset: 'custom',
      behavior: 'persistent',
    };
    upsertGraphic(blank);
    setTemplateOpen(false);
    setNewTemplateName('');
    setNewTemplateKey('');
    try {
      await api.createTemplate({ name, category: 'Custom', graphic: structuredClone(blank), sourceThemeId: theme.id });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      toast('Template added', `${name} is in My Templates and ready to design.`, 'ok');
    } catch (err) {
      toast('Template added to this theme', err instanceof Error ? err.message : 'Could not save it to My Templates.', 'error');
    }
  };

  const myTemplates = data?.templates ?? [];

  const insertUserTemplate = (template: UserTemplate) => {
    const clone = structuredClone(template.graphic);
    clone.id = uid('graphic');
    clone.key = `custom-${template.id.replace(/[^a-z0-9]+/gi, '-').slice(0, 24)}-${Date.now().toString(36)}`;
    clone.name = template.name;
    upsertGraphic(clone);
    setTemplateOpen(false);
    toast('My template added', `${template.name} is now editable in this theme.`, 'ok');
  };

  const saveCurrentTemplate = async () => {
    if (!graphic) return;
    if (!templateName.trim()) {
      toast('Give the template a name', 'A name is required to save it to My Templates.', 'error');
      return;
    }
    try {
      await api.createTemplate({
        name: templateName.trim(),
        category: templateCategory,
        graphic: structuredClone(graphic),
        sourceThemeId: theme.id,
      });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      setSaveTemplateOpen(false);
      setTemplateName('');
      toast('Saved to My Templates', `${templateName.trim()} can now be added to any theme.`, 'ok');
    } catch (err) {
      toast('Could not save template', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const deleteUserTemplate = async (template: UserTemplate) => {
    if (!window.confirm(`Delete “${template.name}” from My Templates?`)) return;
    try {
      await api.deleteTemplate(template.id);
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      toast('Template deleted', template.name);
    } catch (err) {
      toast('Could not delete template', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const saveComponent = () => {
    if (!graphic || !selectedIds.length) return;
    const items = graphic.elements.filter((e) => selectedIds.includes(e.id));
    if (!items.length) return;
    const minX = Math.min(...items.map((e) => e.x));
    const minY = Math.min(...items.map((e) => e.y));
    const maxX = Math.max(...items.map((e) => e.x + e.w));
    const maxY = Math.max(...items.map((e) => e.y + e.h));
    const group: SceneElement = {
      id: uid('group'),
      name: savedName.trim() || 'Saved component',
      type: 'group',
      x: 0,
      y: 0,
      w: maxX - minX,
      h: maxY - minY,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      style: {},
      children: items.map((e) => {
        const clone = structuredClone(e);
        clone.x -= minX;
        clone.y -= minY;
        return clone;
      }),
    };
    const next = [{ id: uid('cmp'), name: group.name, element: group, createdAt: new Date().toISOString() }, ...savedComponents].slice(0, 30);
    setSavedComponents(next);
    setStoredJSON('cms:saved-components', next);
    setSavedName('');
    toast('Component saved', `${group.name} · ${items.length} layers. Reusable from this panel.`, 'ok');
  };

  const insertComponent = (entry: SavedComponent) => {
    const clone = regenerateIds(entry.element);
    clone.x = 960 - clone.w / 2;
    clone.y = 540 - clone.h / 2;
    addElement(clone);
    toast('Component inserted', `${entry.name} placed as named layers.`, 'ok');
  };

  const addAsset = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api.createAsset({ name: file.name.replace(/\.[^.]+$/, ''), src: String(reader.result), kind: 'upload', license: 'User supplied' });
        await qc.invalidateQueries({ queryKey: ['bootstrap'] });
        toast('Asset uploaded', 'Available in the asset library and studio.');
      } catch (err) {
        toast('Upload failed', err instanceof Error ? err.message : 'Unknown error', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const tabMeta: Array<{ id: DockTab; label: string; icon: typeof Layers }> = [
    { id: 'layers', label: 'Layers', icon: Layers },
    { id: 'components', label: 'Component library', icon: Shapes },
    { id: 'assets', label: 'Assets', icon: ImageIcon },
    { id: 'motion', label: 'Animation presets', icon: Sparkles },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  ];
  const visibleTabs = tabMeta.filter((t) => studioMode === 'pro' || t.id !== 'motion');

  return (
    <aside className="flex w-[266px] shrink-0 flex-col border-r border-ink-700/80 bg-ink-900">
      <div className="flex h-9 items-center justify-between border-b border-ink-700/80 px-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
          {tab === 'layers' ? 'Layer stack' : tab === 'components' ? 'Component library' : tab === 'assets' ? 'Assets' : tab === 'motion' ? 'Animation presets' : 'Templates'}
        </span>
        <span className="text-[12px] tabular-nums text-muted">
          {tab === 'templates'
            ? theme.graphics.length
            : tab === 'motion'
              ? graphic?.animations.length ?? 0
              : tab === 'assets'
                ? data?.assets.length ?? 0
                : totalLayers}
        </span>
      </div>
      <div
        className="grid border-b border-ink-700/80"
        style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
      >
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            title={t.label}
            aria-label={t.label}
            className={cn(
              'flex h-9 items-center justify-center border-b-2 transition-colors',
              tab === t.id ? 'border-accent text-paper' : 'border-transparent text-muted hover:text-paper',
            )}
          >
            <t.icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      {tab === 'layers' && (
        <>
          <div className="flex items-center gap-1 border-b border-ink-700/60 px-2 py-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter layers" className="h-6 pl-6 text-[12px]" />
            </div>
            <Button size="xs" variant="ghost" onClick={groupSelected} disabled={selectedIds.length < 2} title="Group (Ctrl G)">
              <Frame className="h-3 w-3" />
            </Button>
            <Button size="xs" variant="ghost" onClick={ungroupSelected} disabled={selectedIds.length !== 1} title="Ungroup (Ctrl Shift G)">
              <Layers className="h-3 w-3" />
            </Button>
            <Button size="xs" variant="ghost" onClick={duplicateSelected} disabled={!selectedIds.length} title="Duplicate (Ctrl D)">
              <Copy className="h-3 w-3" />
            </Button>
            <Button size="xs" variant="ghost" onClick={deleteSelected} disabled={!selectedIds.length} className="text-[#b42318] hover:text-[#8f1c12]" title="Delete">
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto py-1">
            {layers.length === 0 && <p className="px-3 py-6 text-center text-[12px] text-muted">No layers match.</p>}
            {layers.map(({ el, depth }) => {
              const Icon = iconFor(el);
              const active = selectedIds.includes(el.id);
              const animated = graphic?.animations.some((a) => a.elementId === el.id);
              return (
                <div
                  key={el.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    dragId.current = el.id;
                  }}
                  onDragEnd={() => {
                    dragId.current = null;
                    setDropTarget(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!dragId.current || dragId.current === el.id) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
                    const mode = el.type === 'group'
                      ? ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside'
                      : ratio < 0.5 ? 'before' : 'after';
                    setDropTarget((prev) => (prev?.id === el.id && prev.mode === mode ? prev : { id: el.id, mode }));
                  }}
                  onDragLeave={() => setDropTarget((prev) => (prev?.id === el.id ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dragged = dragId.current;
                    if (!dragged || dragged === el.id) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
                    const mode = el.type === 'group'
                      ? ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside'
                      : ratio < 0.5 ? 'before' : 'after';
                    moveElement(dragged, el.id, mode);
                    dragId.current = null;
                    setDropTarget(null);
                  }}
                  onClick={() => select([el.id])}
                  onDoubleClick={() => setEditing(el.id)}
                  className={cn(
                    'group flex h-[30px] cursor-default items-center gap-1.5 border pr-1.5 text-[12px] transition-colors',
                    active ? 'border-select/25 bg-select/10 text-paper' : 'border-transparent text-muted hover:bg-ink-850 hover:text-paper',
                    dropTarget?.id === el.id && dropTarget.mode === 'inside' && 'border-accent/60 bg-accent/10 ring-1 ring-inset ring-accent/40',
                    dropTarget?.id === el.id && dropTarget.mode === 'before' && 'border-t-accent',
                    dropTarget?.id === el.id && dropTarget.mode === 'after' && 'border-b-accent',
                  )}
                  style={{ paddingLeft: 6 + depth * 12 }}
                  title={el.type === 'group' ? `${el.name} · group — drop layers here to nest` : `${el.name} · ${el.type}`}
                >
                  {el.type === 'group' && el.children?.length ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedLayers((prev) => ({ ...prev, [el.id]: !prev[el.id] }));
                      }}
                      className="flex h-4 w-3 shrink-0 items-center justify-center text-muted hover:text-paper"
                      title={expandedLayers[el.id] ? 'Collapse group' : 'Expand group'}
                    >
                      <ChevronDown className={cn('h-3 w-3 transition-transform', !expandedLayers[el.id] && '-rotate-90')} />
                    </button>
                  ) : (
                    <span className="w-3 shrink-0" />
                  )}
                  <span className="flex w-3 justify-center text-muted">
                    <Icon className="h-3 w-3" />
                  </span>
                  {editing === el.id ? (
                    <input
                      autoFocus
                      defaultValue={el.name}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        updateElement(el.id, { name: e.target.value || el.name });
                        setEditing(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      className="h-5 min-w-0 flex-1 rounded-[2px] border border-select/50 bg-ink-800 px-1 text-[12px] text-paper outline-none"
                    />
                  ) : (
                    <span className={cn('min-w-0 flex-1 truncate', !el.visible && 'line-through opacity-40')}>{el.name}</span>
                  )}
                  {animated && <span className="h-1 w-1 rounded-full bg-accent" title="Animated" />}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(el.id);
                    }}
                    className="flex h-4 w-4 items-center justify-center text-muted opacity-0 hover:text-paper group-hover:opacity-100"
                    title="Rename layer"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleVisibility(el.id);
                    }}
                    className="flex h-4 w-4 items-center justify-center text-muted opacity-0 hover:text-paper group-hover:opacity-100"
                    title={el.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {el.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-accent" />}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLock(el.id);
                    }}
                    className={cn('flex h-4 w-4 items-center justify-center text-muted hover:text-paper', el.locked && 'text-accent opacity-100')}
                    title={el.locked ? 'Unlock layer' : 'Lock layer'}
                  >
                    {el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 opacity-0 group-hover:opacity-100" />}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-ink-700/60 px-2 py-1.5">
            <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Top layer first · drop on a group centre to nest</span>
            <div className="flex items-center gap-0.5">
              <button onClick={() => selectedIds[0] && nudgeLayer(selectedIds[0], 1)} disabled={!selectedIds.length} className="rounded p-1 text-muted hover:bg-ink-800 hover:text-paper disabled:opacity-30" title="Bring forward">
                <ChevronUp className="h-3 w-3" />
              </button>
              <button onClick={() => selectedIds[0] && nudgeLayer(selectedIds[0], -1)} disabled={!selectedIds.length} className="rounded p-1 text-muted hover:bg-ink-800 hover:text-paper disabled:opacity-30" title="Send backward">
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          </div>
        </>
      )}

      {tab === 'components' && (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2.5">
          <div className="rounded-[5px] border border-ink-700 bg-ink-850 p-2">
            <div className="flex items-center gap-1.5">
              <Save className="h-3 w-3 text-select" />
              <span className="text-[12px] font-semibold uppercase tracking-[0.09em] text-muted">Save selection</span>
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <Input value={savedName} onChange={(e) => setSavedName(e.target.value)} placeholder="Component name" className="h-6 text-[12px]" />
              <Button size="xs" variant="outline" onClick={saveComponent} disabled={!selectedIds.length}>Save</Button>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-muted">Groups the selected layers into a reusable component stored in this workspace.</p>
            {savedComponents.length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-ink-700 pt-1.5">
                {savedComponents.map((entry) => (
                  <div key={entry.id} className="flex items-center gap-1 rounded-[3px] px-1 py-0.5 hover:bg-ink-800">
                    <button
                      onClick={() => insertComponent(entry)}
                      draggable
                      onDragStart={(e) => writeInsertPayload(e, { kind: 'component', id: entry.id })}
                      className="min-w-0 flex-1 cursor-grab truncate text-left text-[12px] text-paper/80 hover:text-paper active:cursor-grabbing"
                      title="Click to insert · drag onto the canvas to place"
                    >
                      {entry.name}
                    </button>
                    <span className="text-[7.5px] text-muted">{entry.element.children?.length ?? 0}L</span>
                    <button
                      onClick={() => {
                        const next = savedComponents.filter((x) => x.id !== entry.id);
                        setSavedComponents(next);
                        setStoredJSON('cms:saved-components', next);
                      }}
                      className="text-muted hover:text-[#b42318]"
                      title="Delete saved component"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Live components</p>
            <button
              onClick={addThisOver}
              className="group flex w-full items-start gap-2 rounded-[5px] border border-select/30 bg-select/5 p-2 text-left transition-colors hover:border-select/50 hover:bg-select/10"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border border-select/30 bg-ink-850 text-select">
                <Activity className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-medium text-paper">This over</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted">
                  Ball-by-ball chips from live data. Place it under the bowler.
                </span>
              </span>
            </button>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Cricket blocks</p>
            <div className="space-y-1">
              {BLOCKS.map((block) => (
                <button
                  key={block.id}
                  onClick={() => addBlock(block.id)}
                  draggable
                  onDragStart={(e) => writeInsertPayload(e, { kind: 'block', id: block.id })}
                  title="Click to add · drag onto the canvas to place"
                  className="group flex w-full cursor-grab items-start gap-2 rounded-[5px] border border-ink-700 bg-ink-850 p-2 text-left transition-colors hover:border-ink-600 hover:bg-ink-800 active:cursor-grabbing"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border border-ink-600 bg-ink-800 text-accent">
                    <Plus className="h-3 w-3" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium text-paper">{block.name}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">{block.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Primitives</p>
            <div className="grid grid-cols-5 gap-1">
              {[
                ['rect', Square, 'Rectangle'],
                ['circle', Circle, 'Circle'],
                ['ellipse', Circle, 'Ellipse'],
                ['triangle', Triangle, 'Triangle'],
                ['polygon', Shapes, 'Polygon'],
                ['line', Minus, 'Line'],
              ].map(([kind, Icon, label]) => {
                const I = Icon as typeof Square;
                return (
                  <button
                    key={String(kind)}
                    onClick={() => addElement(primitiveBlock(kind as PrimitiveKind, theme))}
                    draggable
                    onDragStart={(e) => writeInsertPayload(e, { kind: 'primitive', id: kind as PrimitiveKind })}
                    title={`${String(label)} · click or drag onto the canvas`}
                    className="flex h-9 cursor-grab items-center justify-center rounded-[4px] border border-ink-700 bg-ink-850 text-muted transition-colors hover:border-ink-600 hover:text-paper active:cursor-grabbing"
                  >
                    <I className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Typography</p>
            <div className="grid grid-cols-2 gap-1">
              {[
                ['heading', 'Heading'],
                ['numeral', 'Numeral'],
                ['label', 'Micro label'],
                ['paragraph', 'Paragraph'],
              ].map(([kind, label]) => (
                <button
                  key={kind}
                  onClick={() => addElement(typeBlock(kind as TypeBlockKind, theme))}
                  draggable
                  onDragStart={(e) => writeInsertPayload(e, { kind: 'type', id: kind as TypeBlockKind })}
                  title="Click to add · drag onto the canvas to place"
                  className="h-8 cursor-grab rounded-[4px] border border-ink-700 bg-ink-850 text-[12px] text-muted transition-colors hover:border-ink-600 hover:text-paper active:cursor-grabbing"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Brand colours</p>
            <div className="flex flex-wrap gap-1">
              {(Object.entries(theme.palette) as Array<[keyof Theme['palette'], string]>).map(([key, color]) => (
                <button
                  key={key}
                  type="button"
                  disabled={!selectedIds.length}
                  onClick={() => applyBrandColor(color)}
                  title={selectedIds.length ? `Apply ${key} to the selected layer${selectedIds.length > 1 ? 's' : ''}` : 'Select a layer first'}
                  className="flex items-center gap-1 rounded-[4px] border border-ink-700 bg-ink-850 px-1.5 py-1 text-[10px] capitalize text-muted transition-colors hover:border-ink-600 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="h-3 w-3 rounded-[2px] border border-black/10" style={{ background: color }} />
                  {key}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted">Select a layer, then tap a swatch to recolour it with the brand palette.</p>
          </div>
          <p className="rounded-[4px] border border-ink-700 bg-ink-850/60 p-2 text-[12px] leading-relaxed text-muted">
            Blocks are composed of named, independently editable layers. Click to add, or drag any item onto the canvas to place it exactly where you want.
          </p>
        </div>
      )}

      {tab === 'assets' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-1 border-b border-ink-700/60 p-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search assets" className="h-6 pl-6 text-[12px]" />
            </div>
            <Button size="xs" variant="outline" icon={<Upload className="h-3 w-3" />} onClick={() => uploadRef.current?.click()}>
              Upload
            </Button>
            <input
              ref={uploadRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void addAsset(file);
                e.target.value = '';
              }}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <div className="grid grid-cols-2 gap-1.5">
              {(data?.assets ?? [])
                .filter((a) => !query || a.name.toLowerCase().includes(query.toLowerCase()))
                .slice(0, 40)
                .map((asset) => (
                  <button
                    key={asset.id}
                    onClick={() => {
                      const isPortrait = asset.kind === 'portrait';
                      const el = image(asset.name, isPortrait ? 740 : 820, isPortrait ? 260 : 400, isPortrait ? 400 : 280, isPortrait ? 520 : 280, asset.src, { role: 'asset' });
                      addElement(el);
                    }}
                    draggable
                    onDragStart={(e) =>
                      writeInsertPayload(e, {
                        kind: 'asset',
                        id: asset.id,
                        name: asset.name,
                        src: asset.src,
                        portrait: asset.kind === 'portrait',
                      })
                    }
                    className="group cursor-grab overflow-hidden rounded-[4px] border border-ink-700 bg-ink-850 text-left transition-colors hover:border-select/40 active:cursor-grabbing"
                    title={`Add ${asset.name} · click or drag onto the canvas`}
                  >
                    <span className="block aspect-square overflow-hidden bg-ink-900">
                      <img src={asset.src} alt={asset.name} className="h-full w-full object-contain p-1.5 transition-transform duration-200 group-hover:scale-[1.04]" />
                    </span>
                    <span className="block truncate border-t border-ink-700/70 px-1.5 py-1 text-[12px] text-muted">{asset.name}</span>
                  </button>
                ))}
            </div>
          </div>
          <p className="border-t border-ink-700/60 p-2 text-[12px] leading-relaxed text-muted">All bundled crests and portraits are original placeholder artwork. Uploaded assets are your responsibility to license.</p>
        </div>
      )}

      {tab === 'motion' && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
          <div className="flex items-center gap-1.5 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-muted">
            <Wand2 className="h-3 w-3 text-accent" />
            {selectedIds.length ? `Applies to ${selectedIds.length} selected layer${selectedIds.length > 1 ? 's' : ''}` : 'Select a layer to apply a preset'}
          </div>
          {['Reveal', 'Energy', 'Editorial', 'Data', 'Event'].map((group) => (
            <div key={group}>
              <p className="mb-1 mt-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">{group}</p>
              <div className="space-y-1">
                {ANIMATION_PRESETS.filter((p) => p.group === group).map((preset) => (
                  <button
                    key={preset.id}
                    disabled={!selectedIds.length}
                    onClick={() => {
                      applyAnimationPreset(preset.id);
                      toast('Motion applied', `${preset.name} · ${preset.duration.toFixed(2)}s`);
                    }}
                    className="w-full rounded-[4px] border border-ink-700 bg-ink-850 p-2 text-left transition-colors hover:border-accent/40 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-paper">{preset.name}</span>
                      <span className="text-[12px] tabular-nums text-muted">{preset.duration.toFixed(2)}s</span>
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">{preset.description}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div>
            <p className="mb-1 mt-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">All-time loops</p>
            <p className="mb-1.5 text-[12px] leading-snug text-muted">Keep layers animating the whole time they are on screen, independent of the timeline. Select one or more layers, then tap a loop.</p>
            <div className="grid grid-cols-2 gap-1">
              {LOOP_PRESETS.map((loop) => (
                <button
                  key={loop.id}
                  disabled={!selectedIds.length}
                  onClick={() => {
                    setElementLoop(loop.id);
                    toast('All-time loop', `${loop.name} · runs continuously`);
                  }}
                  title={loop.description}
                  className="rounded-[4px] border border-ink-700 bg-ink-850 p-2 text-left transition-colors hover:border-accent/40 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-paper">{loop.name}</span>
                    <span className="text-[12px] tabular-nums text-muted">{loop.duration.toFixed(1)}s</span>
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{loop.description}</span>
                </button>
              ))}
            </div>
            <button
              disabled={!selectedIds.length}
              onClick={() => {
                setElementLoop(null);
                toast('Loop removed', 'The layer keeps only its timeline motion.');
              }}
              className="mt-1 w-full rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-muted transition-colors hover:border-ink-600 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
            >
              Remove all-time loop
            </button>
          </div>
          {!!graphic?.animations.length && (
            <div className="pt-2">
              <p className="mb-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Active tracks</p>
              {graphic.animations.map((track) => {
                const el = graphic.elements.find((e) => e.id === track.elementId);
                return (
                  <div key={track.id} className="flex items-center gap-1 border-b border-ink-800 py-1 text-[12px] text-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    <span className="min-w-0 flex-1 truncate">{el?.name ?? 'Missing layer'}</span>
                    <span className="tabular-nums">{track.keyframes.length}K</span>
                    <button onClick={() => removeTracks([track.elementId])} className="text-muted hover:text-[#b42318]" title="Remove animation track">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'templates' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-1.5 border-b border-ink-700/60 p-2">
            <Button size="xs" variant="primary" icon={<FilePlus2 className="h-3 w-3" />} onClick={() => setTemplateOpen(true)}>Add template</Button>
            <Button
              size="xs"
              variant="outline"
              icon={<Save className="h-3 w-3" />}
              title="Save the current graphic to My Templates"
              onClick={() => {
                if (!graphic) return;
                setTemplateName(graphic.name);
                setTemplateCategory('Custom');
                setSaveTemplateOpen(true);
              }}
              disabled={!graphic}
            >
              Save
            </Button>
            <span className="ml-auto text-[12px] tabular-nums text-muted">{theme.graphics.length} total</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
            <p className="mb-2 text-[12px] leading-relaxed text-muted">Select a graphic to open it. Pencil or double-click renames. Copy adds an editable variant. The bin removes custom templates. Restore rebuilds a built-in starter layout.</p>
            {myTemplates.length > 0 && (
              <div className="mb-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-select">My templates</p>
                  <button onClick={() => setTemplateOpen(true)} className="text-[11px] text-muted hover:text-paper">
                    Manage · {myTemplates.length}
                  </button>
                </div>
                <div className="space-y-1">
                  {myTemplates.slice(0, 4).map((tpl) => (
                    <button
                      key={tpl.id}
                      onClick={() => insertUserTemplate(tpl)}
                      className="flex w-full items-center gap-1.5 rounded-[4px] border border-select/25 bg-select/5 px-2 py-1.5 text-left text-[12px] text-paper transition-colors hover:border-select/50 hover:bg-select/10"
                    >
                      <LayoutTemplate className="h-3 w-3 shrink-0 text-select" />
                      <span className="min-w-0 flex-1 truncate">{tpl.name}</span>
                      <Plus className="h-3 w-3 shrink-0 text-muted" />
                    </button>
                  ))}
                  {myTemplates.length > 4 && (
                    <button onClick={() => setTemplateOpen(true)} className="w-full rounded-[4px] border border-dashed border-ink-600 py-1 text-[11px] text-muted hover:text-paper">
                      View all {myTemplates.length} templates
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="space-y-1">
              {theme.graphics.map((g) => {
                const builtIn = GRAPHIC_KEYS.includes(g.key as GraphicKey);
                const group = groupForGraphic(g);
                const groupTag = group === 'TRANSITION' ? 'TRN' : group === 'REPLAY' ? 'RPL' : group === 'EVENT' ? 'EVT' : '';
                return (
                  <div
                    key={g.key}
                    className={cn(
                      'group flex items-center gap-1.5 rounded-[4px] border px-2 py-1.5 transition-colors',
                      g.key === graphicKey ? 'border-accent/30 bg-accent/5' : 'border-ink-700 bg-ink-850 hover:border-ink-600',
                    )}
                  >
                    {renamingGraphic === g.key ? (
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <LayoutTemplate className="h-3 w-3 shrink-0 text-accent" />
                        <Input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => finishGraphicRename(false)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                            if (e.key === 'Escape') { e.preventDefault(); finishGraphicRename(true); }
                          }}
                          className="h-6 min-w-0 flex-1 text-[12px]"
                          aria-label="Template name"
                        />
                        {!builtIn && <span className="rounded-[2px] bg-select/10 px-1 py-px text-[9px] uppercase tracking-[0.05em] text-select">custom</span>}
                      </div>
                    ) : (
                      <button
                        onClick={() => setActiveGraphic(g.key)}
                        onDoubleClick={() => beginGraphicRename(g.key, g.name)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        title="Double-click to rename"
                      >
                        <LayoutTemplate className={cn('h-3 w-3 shrink-0', g.key === graphicKey ? 'text-accent' : 'text-muted')} />
                        <span className="min-w-0 flex-1 truncate text-[12px] text-paper">{g.name}</span>
                        {groupTag && <span className="shrink-0 rounded-[2px] border border-ink-600 px-1 py-px text-[8px] uppercase tracking-[0.04em] text-muted" title={`${group} layer`}>{groupTag}</span>}
                        {!builtIn && <span className="rounded-[2px] bg-select/10 px-1 py-px text-[9px] uppercase tracking-[0.05em] text-select">custom</span>}
                      </button>
                    )}
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        onClick={() => beginGraphicRename(g.key, g.name)}
                        className="flex h-5 w-5 items-center justify-center rounded-[3px] text-muted hover:bg-ink-750 hover:text-paper"
                        title="Rename template"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => cloneAsTemplate(g)}
                        className="flex h-5 w-5 items-center justify-center rounded-[3px] text-muted hover:bg-ink-750 hover:text-paper"
                        title="Add an editable copy"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      {builtIn ? (
                        <button
                          onClick={() => {
                            const fresh = buildGraphic(theme, g.key as GraphicKey);
                            upsertGraphic(fresh);
                            toast('Template restored', `${fresh.name} rebuilt with ${fresh.elements.length} layers.`);
                          }}
                          className="flex h-5 w-5 items-center justify-center rounded-[3px] text-muted hover:bg-ink-750 hover:text-paper"
                          title="Restore generated layout"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      ) : (
                        <button
                          onClick={() => setDeleteTarget({ key: g.key, name: g.name })}
                          className="flex h-5 w-5 items-center justify-center rounded-[3px] text-muted hover:bg-[#fef2f2] hover:text-[#b42318]"
                          title="Remove custom template"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={templateOpen}
        onClose={() => {
          setTemplateOpen(false);
          setNewTemplateName('');
          setNewTemplateKey('');
        }}
        title="Add template"
        description="Give it a name and a stable template ID. A blank 1920×1080 template will be added and saved to My Templates."
        width="max-w-[440px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTemplateOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addNamedTemplate} disabled={!newTemplateName.trim()}>Create template</Button>
          </>
        }
      >
        <Field label="Template name">
          <Input
            autoFocus
            value={newTemplateName}
            onChange={(e) => setNewTemplateName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addNamedTemplate(); }}
            placeholder="e.g. Player reveal, Lower third"
          />
        </Field>
        <Field label="Template ID" hint="stable key">
          <Select value={newTemplateKey} onChange={(e) => setNewTemplateKey(e.target.value)} className="font-mono">
            <option value="">Auto · custom ID</option>
            {GRAPHIC_KEYS.map((key) => (
              <option key={key} value={key}>{GRAPHIC_LABELS[key]} — {key}</option>
            ))}
          </Select>
        </Field>
        <p className="text-[9px] leading-relaxed text-muted">
          Pick <code>event-six</code>, <code>event-four</code>, <code>event-wicket</code> or <code>event-milestone</code> to connect this template to CrikApp scoring.
        </p>
      </Modal>

      <Modal
        open={saveTemplateOpen}
        onClose={() => setSaveTemplateOpen(false)}
        title="Save to My Templates"
        description="Save the current graphic as a reusable template. It will be available in every theme."
        width="max-w-[480px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaveTemplateOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={<Save className="h-3.5 w-3.5" />} onClick={() => void saveCurrentTemplate()} disabled={!templateName.trim() || !graphic}>
              Save template
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Template name">
            <Input autoFocus value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="e.g. Replay wipe, Powerplay card, Player reveal" />
          </Field>
          <Field label="Category">
            <Select value={templateCategory} onChange={(e) => setTemplateCategory(e.target.value)}>
              {['Custom', 'Replay', 'Player', 'Team', 'Match', 'Lower third', 'Event'].map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          {graphic && (
            <div className="rounded-[5px] border border-ink-700 bg-ink-900/60 px-2.5 py-2">
              <p className="text-[11px] uppercase tracking-[0.08em] text-muted">Captured graphic</p>
              <p className="mt-0.5 text-[12px] font-medium text-paper">{graphic.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">{graphic.elements.length} layers · {graphic.animations.length} motion tracks · {graphic.width} × {graphic.height}</p>
            </div>
          )}
          <p className="text-[11px] leading-relaxed text-muted">The template is stored in the workspace, not inside the theme. You can insert it into any theme and keep editing the copy.</p>
        </div>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete template"
        description={deleteTarget ? `Remove “${deleteTarget.name}” from this theme? This cannot be undone.` : undefined}
        width="max-w-[400px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="primary" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={confirmDeleteTemplate}>Delete template</Button>
          </>
        }
      >
        <p className="text-[12px] leading-relaxed text-muted">Copies saved in My Templates are separate and stay available.</p>
      </Modal>
    </aside>
  );
}
