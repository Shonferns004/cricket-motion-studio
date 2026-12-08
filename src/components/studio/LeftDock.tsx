import { useMemo, useRef, useState } from 'react';
import {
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
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from '@/domain/types';
import { BLOCKS, primitiveBlock, typeBlock } from '@/domain/components';
import { ANIMATION_PRESETS } from '@/domain/animations';
import { buildGraphic, createBlankGraphic } from '@/domain/graphics';
import { useEditor } from '@/store/editorStore';
import { useBootstrap } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { cn, getStoredJSON, setStoredJSON, uid } from '@/lib/utils';
import { Button, Field, Input, Modal, Select, toast } from '@/components/ui';
import { image } from '@/domain/scene';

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
    default:
      return Square;
  }
};

export function LeftDock({ theme, graphicKey }: { theme: Theme; graphicKey: string }) {
  const [tab, setTab] = useState<DockTab>('layers');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [savedName, setSavedName] = useState('');
  const [savedComponents, setSavedComponents] = useState<SavedComponent[]>(() => getStoredJSON<SavedComponent[]>('cms:saved-components', []));
  const [templateOpen, setTemplateOpen] = useState(false);
  const [sourceThemeId, setSourceThemeId] = useState('');
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState('Custom');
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
  const moveLayer = useEditor((s) => s.moveLayer);
  const nudgeLayer = useEditor((s) => s.nudgeLayer);
  const updateElement = useEditor((s) => s.updateElement);
  const applyAnimationPreset = useEditor((s) => s.applyAnimationPreset);
  const removeTracks = useEditor((s) => s.removeTracks);
  const upsertGraphic = useEditor((s) => s.upsertGraphic);
  const removeGraphic = useEditor((s) => s.removeGraphic);
  const setActiveGraphic = useEditor((s) => s.setActiveGraphic);

  const layers = useMemo(() => {
    const list = [...(graphic?.elements ?? [])].reverse();
    if (!query.trim()) return list;
    return list.filter((l) => l.name.toLowerCase().includes(query.toLowerCase()));
  }, [graphic?.elements, query]);

  const addBlock = (id: string) => {
    const block = BLOCKS.find((b) => b.id === id);
    if (block) {
      const el = block.build(theme);
      el.id = uid('el');
      addElement(el);
      toast(`${block.name} added`, 'Named layers are ready in the inspector.');
    }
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

  const addBlankTemplate = (width: number, height: number) => {
    const label = `${width}×${height}`;
    const blank = createBlankGraphic(theme, `Custom graphic ${label}`, width, height);
    upsertGraphic(blank);
    setTemplateOpen(false);
    toast('New canvas added', `${label} starter ready to design.`, 'ok');
  };

  const otherThemes = (data?.themes ?? []).filter((t) => t.id !== theme.id);
  const sourceTheme = otherThemes.find((t) => t.id === sourceThemeId) ?? otherThemes[0];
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
                : graphic?.elements.length ?? 0}
        </span>
      </div>
      <div className="grid grid-cols-5 border-b border-ink-700/80">
        {tabMeta.map((t) => (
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
            {layers.map((el) => {
              const Icon = iconFor(el);
              const active = selectedIds.includes(el.id);
              const animated = graphic?.animations.some((a) => a.elementId === el.id);
              return (
                <div
                  key={el.id}
                  draggable
                  onDragStart={() => {
                    dragId.current = el.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragId.current && dragId.current !== el.id) {
                      const targetIndex = graphic.elements.findIndex((x) => x.id === el.id);
                      moveLayer(dragId.current, targetIndex);
                    }
                    dragId.current = null;
                  }}
                  onClick={(e) => select([el.id])}
                  onDoubleClick={() => setEditing(el.id)}
                  className={cn(
                    'group flex h-[30px] cursor-default items-center gap-1.5 border border-transparent px-1.5 text-[12px] transition-colors',
                    active ? 'border-select/25 bg-select/10 text-paper' : 'text-muted hover:bg-ink-850 hover:text-paper',
                  )}
                  title={`${el.name} · ${el.type}`}
                >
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
            <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Top layer first</span>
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
                    <button onClick={() => insertComponent(entry)} className="min-w-0 flex-1 truncate text-left text-[12px] text-paper/80 hover:text-paper" title="Insert component">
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
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Cricket blocks</p>
            <div className="space-y-1">
              {BLOCKS.map((block) => (
                <button
                  key={block.id}
                  onClick={() => addBlock(block.id)}
                  className="group flex w-full items-start gap-2 rounded-[5px] border border-ink-700 bg-ink-850 p-2 text-left transition-colors hover:border-ink-600 hover:bg-ink-800"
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
                ['path', PenTool, 'Bezier'],
              ].map(([kind, Icon, label]) => {
                const I = Icon as typeof Square;
                return (
                  <button
                    key={String(kind)}
                    onClick={() => addElement(primitiveBlock(kind as 'rect', theme))}
                    title={String(label)}
                    className="flex h-9 items-center justify-center rounded-[4px] border border-ink-700 bg-ink-850 text-muted transition-colors hover:border-ink-600 hover:text-paper"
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
                  onClick={() => addElement(typeBlock(kind as 'heading', theme))}
                  className="h-8 rounded-[4px] border border-ink-700 bg-ink-850 text-[12px] text-muted transition-colors hover:border-ink-600 hover:text-paper"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="rounded-[4px] border border-ink-700 bg-ink-850/60 p-2 text-[12px] leading-relaxed text-muted">
            Blocks are composed of named, independently editable layers. Text fields carry live match bindings.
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
                    className="group overflow-hidden rounded-[4px] border border-ink-700 bg-ink-850 text-left transition-colors hover:border-select/40"
                    title={`Add ${asset.name}`}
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
            <p className="mb-2 text-[12px] leading-relaxed text-muted">Select a graphic to open it. Restore rebuilds the generated starter layout. Copy adds an editable variant to this theme.</p>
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
                return (
                  <div
                    key={g.key}
                    className={cn(
                      'group flex items-center gap-1.5 rounded-[4px] border px-2 py-1.5 transition-colors',
                      g.key === graphicKey ? 'border-accent/30 bg-accent/5' : 'border-ink-700 bg-ink-850 hover:border-ink-600',
                    )}
                  >
                    <button onClick={() => setActiveGraphic(g.key)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <LayoutTemplate className={cn('h-3 w-3 shrink-0', g.key === graphicKey ? 'text-accent' : 'text-muted')} />
                      <span className="min-w-0 flex-1 truncate text-[12px] text-paper">{g.name}</span>
                      {!builtIn && <span className="rounded-[2px] bg-select/10 px-1 py-px text-[9px] uppercase tracking-[0.05em] text-select">custom</span>}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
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
                          onClick={() => {
                            if (window.confirm(`Remove “${g.name}” from this theme?`)) {
                              removeGraphic(g.key);
                              toast('Template removed', g.name);
                            }
                          }}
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
        onClose={() => setTemplateOpen(false)}
        title="Add a template"
        description="Start a new canvas, copy a starter layout, or bring a graphic in from another theme."
        width="max-w-[780px]"
        footer={<Button variant="ghost" onClick={() => setTemplateOpen(false)}>Close</Button>}
      >
        <div className="space-y-5">
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">My templates</h3>
                <p className="mt-0.5 text-[11px] text-muted">Your own reusable broadcast graphics, available in every theme.</p>
              </div>
              <Button
                size="xs"
                variant="outline"
                icon={<Save className="h-3 w-3" />}
                onClick={() => {
                  if (!graphic) return;
                  setTemplateName(graphic.name);
                  setTemplateCategory('Custom');
                  setSaveTemplateOpen(true);
                }}
                disabled={!graphic}
              >
                Save current
              </Button>
            </div>
            {myTemplates.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-ink-600 bg-ink-900/50 px-3 py-3">
                <p className="text-[12px] font-medium text-paper">Build your own template library</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">Design a graphic in the studio, then save it. It becomes reusable across any theme and survives theme changes.</p>
              </div>
            ) : (
              <div className="grid max-h-[150px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {myTemplates.map((tpl) => (
                  <div key={tpl.id} className="flex items-center gap-1.5 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5">
                    <button onClick={() => insertUserTemplate(tpl)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-[12px] text-paper hover:text-accent">
                      <LayoutTemplate className="h-3 w-3 shrink-0 text-select" />
                      <span className="min-w-0 flex-1 truncate">{tpl.name}</span>
                      <span className="text-[9px] uppercase tracking-[0.04em] text-muted">{tpl.category}</span>
                    </button>
                    <button onClick={() => void deleteUserTemplate(tpl)} className="text-muted hover:text-[#b42318]" title="Delete my template">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">New canvases</h3>
              <span className="text-[11px] text-muted">theme-matched starter · ready to design</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { w: 1920, h: 1080, label: 'Full HD', ratio: '16:9' },
                { w: 1080, h: 1920, label: 'Vertical', ratio: '9:16' },
                { w: 1080, h: 1080, label: 'Square', ratio: '1:1' },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => addBlankTemplate(item.w, item.h)}
                  className="rounded-[6px] border border-ink-700 bg-ink-850 p-3 text-left transition-colors hover:border-accent/40 hover:bg-ink-800"
                >
                  <span className="flex h-14 items-center justify-center rounded-[3px] border border-ink-700 bg-ink-900">
                    <span className="flex items-center justify-center border border-dashed border-ink-500" style={{ width: item.ratio === '9:16' ? 22 : item.ratio === '1:1' ? 38 : 62, height: item.ratio === '16:9' ? 35 : 38 }} />
                  </span>
                  <span className="mt-2 block text-[12px] font-medium text-paper">{item.label}</span>
                  <span className="block text-[11px] text-muted">{item.w} × {item.h} · {item.ratio}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex justify-end">
              <Button size="xs" variant="outline" icon={<FilePlus2 className="h-3 w-3" />} onClick={() => { if (graphic) cloneAsTemplate(graphic); }} disabled={!graphic}>Copy current graphic</Button>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Starter layouts</h3>
              <span className="text-[11px] text-muted">freshly generated from theme tokens</span>
            </div>
            <div className="grid max-h-[235px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
              {GRAPHIC_KEYS.map((key) => (
                <button
                  key={key}
                  onClick={() => cloneAsTemplate(buildGraphic(theme, key as GraphicKey))}
                  className="flex items-center gap-2 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5 text-left text-[12px] text-muted transition-colors hover:border-accent/40 hover:text-paper"
                >
                  <LayoutTemplate className="h-3 w-3 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{GRAPHIC_LABELS[key]}</span>
                  <Plus className="h-3 w-3" />
                </button>
              ))}
            </div>
          </section>

          {otherThemes.length > 0 && (
            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">From another theme</h3>
                <Select value={sourceTheme?.id ?? ''} onChange={(e) => setSourceThemeId(e.target.value)} className="h-7 w-[190px] text-[11px]">
                  {otherThemes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </div>
              <div className="grid max-h-[155px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {(sourceTheme?.graphics ?? []).slice(0, 18).map((g) => (
                  <button
                    key={g.key}
                    onClick={() => cloneAsTemplate(g, sourceTheme?.name)}
                    className="flex items-center gap-2 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5 text-left text-[12px] text-muted transition-colors hover:border-accent/40 hover:text-paper"
                  >
                    <LayoutTemplate className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    <Plus className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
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
    </aside>
  );
}
