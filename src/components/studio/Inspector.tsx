import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlink,
  Unlock,
  Upload,
} from 'lucide-react';
import type { EasingName, ElementStyle, Graphic, Paint, SceneElement, Theme } from '@/domain/types';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from '@/domain/types';
import { normalizeGraphicKey, useEditor, useSelectedElements } from '@/store/editorStore';
import { buildMatchView, defaultMatchForTheme, resolveBind } from '@/domain/match';
import { graphicBehavior } from '@/domain/motion';
import {
  Badge,
  Button,
  ColorField,
  Field,
  IconButton,
  Input,
  Modal,
  NumberField,
  Section,
  Segmented,
  Select,
  Slider,
  Switch,
  Textarea,
  toast,
} from '@/components/ui';
import { cn, uid } from '@/lib/utils';
import { ANIMATION_PRESETS, LOOP_PRESETS, type LoopKind } from '@/domain/animations';
import { elementText, hexLuminance } from '@/renderer/GraphicsRenderer';
import { solid } from '@/domain/scene';
import { parseElementSpec } from '@/lib/elementSpec';

const EASINGS: EasingName[] = ['power2.out', 'power3.out', 'power4.out', 'power2.inOut', 'back.out(1.7)', 'elastic.out(1,0.5)', 'none', 'steps(4)'];

const FONTS = ['Barlow', 'Barlow Condensed', 'Bebas Neue', 'Chakra Petch', 'Cinzel', 'Anton', 'Orbitron', 'Sora'];

const STANDARD_TEMPLATE_KEYS: readonly string[] = GRAPHIC_KEYS;

const SPEC_EXAMPLE = `Slash — Text
X = 970, Y = 82, W = 30, H = 52
Text: /.
Barlow Condensed, 34, 700, #5A6066, align center`;

const BINDS = [
  ['Teams', ['home.name', 'home.short', 'home.score', 'home.overs', 'home.rr', 'home.logo', 'home.color', 'away.name', 'away.short', 'away.score', 'away.overs', 'away.rr', 'away.logo', 'away.color']],
  ['Match', ['match.tournament', 'match.format', 'match.venue', 'match.city', 'match.status', 'match.target', 'match.required', 'match.ballsRemaining', 'match.equation', 'match.rr', 'match.rrr', 'match.inningsLabel', 'match.toss', 'match.result', 'match.pitch']],
  ['Batting', ['batter.name', 'batter.runs', 'batter.balls', 'batter.fours', 'batter.sixes', 'batter.sr', 'nonStriker.name', 'nonStriker.runs', 'partnership.runs', 'partnership.balls']],
  ['Bowling', ['bowler.name', 'bowler.overs', 'bowler.maidens', 'bowler.runs', 'bowler.wickets', 'bowler.economy', 'bowler.dots']],
  ['Feature', ['featured.name', 'featured.role', 'featured.team', 'featured.teamName', 'featured.portrait', 'featured.jersey', 'featured.matches', 'featured.runs', 'featured.average', 'featured.sr', 'featured.wickets', 'featured.economy']],
  ['Event', ['event.title', 'event.player', 'event.subtitle', 'event.detail', 'event.type']],
  ['Standings', ['points.0.team', 'points.0.played', 'points.0.won', 'points.0.lost', 'points.0.points', 'points.0.nrr', 'points.1.team', 'points.1.points']],
];

function paintColor(paint?: Paint): string {
  if (!paint) return '#ffffff';
  if (paint.type === 'solid') return paint.color;
  return paint.stops[0]?.color ?? '#ffffff';
}

function filledStyle(el: SceneElement): Paint {
  return el.style.fill ?? solid('#ffffff');
}

export function Inspector({ theme, graphicKey }: { theme: Theme; graphicKey: string }) {
  const selected = useSelectedElements();
  const themeMode = useEditor((s) => s.theme);
  const [tab, setTab] = useState<'design' | 'theme'>('design');
  const [radiiLinked, setRadiiLinked] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [specOpen, setSpecOpen] = useState(false);
  const [specText, setSpecText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const t = themeMode ?? theme;

  const updateElement = useEditor((s) => s.updateElement);
  const addElement = useEditor((s) => s.addElement);
  const updateElements = useEditor((s) => s.updateElements);
  const updateStyle = useEditor((s) => s.updateStyle);
  const updateStyleLive = useEditor((s) => s.updateStyleLive);
  const beginHistory = useEditor((s) => s.beginHistory);
  const toggleLock = useEditor((s) => s.toggleLock);
  const toggleVisibility = useEditor((s) => s.toggleVisibility);
  const groupSelected = useEditor((s) => s.groupSelected);
  const ungroupSelected = useEditor((s) => s.ungroupSelected);
  const duplicateSelected = useEditor((s) => s.duplicateSelected);
  const deleteSelected = useEditor((s) => s.deleteSelected);
  const align = useEditor((s) => s.align);
  const distribute = useEditor((s) => s.distribute);
  const nudgeLayer = useEditor((s) => s.nudgeLayer);
  const copyStyle = useEditor((s) => s.copyStyle);
  const pasteStyle = useEditor((s) => s.pasteStyle);
  const copyKeyframes = useEditor((s) => s.copyKeyframes);
  const pasteKeyframes = useEditor((s) => s.pasteKeyframes);
  const setThemeMeta = useEditor((s) => s.setThemeMeta);
  const setFonts = useEditor((s) => s.setFonts);
  const setPaletteColor = useEditor((s) => s.setPaletteColor);
  const playhead = useEditor((s) => s.playhead);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const selectedKeyframe = useEditor((s) => s.selectedKeyframe);
  const setSelectedKeyframe = useEditor((s) => s.setSelectedKeyframe);
  const addKeyframe = useEditor((s) => s.addKeyframe);
  const updateKeyframe = useEditor((s) => s.updateKeyframe);
  const deleteKeyframe = useEditor((s) => s.deleteKeyframe);
  const applyAnimationPreset = useEditor((s) => s.applyAnimationPreset);
  const applyOutro = useEditor((s) => s.applyOutro);
  const setElementLoop = useEditor((s) => s.setElementLoop);
  const requestPreview = useEditor((s) => s.requestPreview);
  const setGraphicDuration = useEditor((s) => s.setGraphicDuration);
  const setGraphicBehavior = useEditor((s) => s.setGraphicBehavior);
  const setFps = useEditor((s) => s.setFps);
  const setGraphicSize = useEditor((s) => s.setGraphicSize);
  const renameGraphic = useEditor((s) => s.renameGraphic);
  const setGraphicKey = useEditor((s) => s.setGraphicKey);
  const setGraphicBackground = useEditor((s) => s.setGraphicBackground);

  const graphic = t.graphics.find((g) => g.key === graphicKey) ?? t.graphics[0];
  const single = selected.length === 1 ? selected[0] : null;
  const ids = selected.map((e) => e.id);
  const track = single ? graphic?.animations.find((a) => a.elementId === single.id) : undefined;
  const previewData = useMemo(() => buildMatchView(defaultMatchForTheme(t.id)), [t.id]);
  const paletteLight = (hexLuminance(t.palette.bgAlt ?? t.palette.bg) ?? 0) > 0.62;
  const defaultChipFill = paletteLight ? '#E2E8F0' : '#3A4150';
  const defaultChipInk = paletteLight ? '#0F172A' : '#FFFFFF';

  const patch = (p: Partial<SceneElement>) => {
    if (single) updateElement(single.id, p);
    else if (ids.length) updateElements(ids, p);
  };
  const style = (p: Partial<ElementStyle>) => {
    if (single) updateStyle(single.id, p);
    else if (ids.length) {
      beginHistory();
      ids.forEach((id) => updateStyleLive(id, p));
    }
  };
  const styleLive = (p: Partial<ElementStyle>) => {
    if (single) updateStyleLive(single.id, p);
    else if (ids.length) updateElements(ids, { style: p });
  };

  const filled = single ? filledStyle(single) : null;
  const gradient = filled?.type === 'linear' || filled?.type === 'radial' ? filled : null;
  const radii = single?.style.radii ?? [0, 0, 0, 0];
  const strokes = single?.style.strokes ?? [];

  const specResult = useMemo(
    () => (specText.trim() ? parseElementSpec(specText, t) : null),
    [specText, t],
  );

  const createFromSpec = () => {
    if (!specResult?.element) return;
    addElement(specResult.element);
    toast('Element added', `${specResult.element.name} · ${specResult.typeLabel ?? specResult.element.type}`);
    setSpecText('');
  };

  const setFillType = (type: 'solid' | 'linear' | 'radial') => {
    if (!single) return;
    if (type === 'solid') {
      style({ fill: solid(paintColor(filled ?? undefined) === '#ffffff' ? t.palette.accent : paintColor(filled ?? undefined)) });
      return;
    }
    const stops = gradient?.stops ?? [
      { id: uid('stop'), color: t.palette.accent, position: 0 },
      { id: uid('stop'), color: t.palette.accent2, position: 1 },
    ];
    style({ fill: type === 'linear' ? { type: 'linear', angle: 120, stops } : { type: 'radial', stops } });
  };

  const updateStop = (id: string, patchStop: { color?: string; position?: number }) => {
    if (!gradient) return;
    style({
      fill: {
        ...gradient,
        stops: gradient.stops.map((s) => (s.id === id ? { ...s, ...patchStop } : s)),
      },
    });
  };

  const addStop = () => {
    if (!gradient) return;
    style({
      fill: {
        ...gradient,
        stops: [...gradient.stops, { id: uid('stop'), color: gradient.stops[gradient.stops.length - 1]?.color ?? '#ffffff', position: 1 }].sort((a, b) => a.position - b.position),
      },
    });
  };

  return (
    <aside className="flex w-[304px] shrink-0 flex-col border-l border-ink-700/80 bg-ink-900">
      <div className="flex h-9 items-center justify-between border-b border-ink-700/80 px-3">
        <div className="flex items-center gap-3">
          <button onClick={() => setTab('design')} className={cn('text-[12px] font-semibold uppercase tracking-[0.12em]', tab === 'design' ? 'text-paper' : 'text-muted hover:text-paper')}>
            Inspector
          </button>
          <button onClick={() => setTab('theme')} className={cn('text-[12px] font-semibold uppercase tracking-[0.12em]', tab === 'theme' ? 'text-paper' : 'text-muted hover:text-paper')}>
            Theme
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton label="Add element from spec" size="xs" onClick={() => setSpecOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
          {single ? (
            <Badge tone="cyan">{single.type}</Badge>
          ) : selected.length > 1 ? (
            <Badge tone="accent">{selected.length} layers</Badge>
          ) : (
            <Badge>No selection</Badge>
          )}
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onPointerDownCapture={(e) => {
          const target = e.target as HTMLInputElement;
          if (target.tagName === 'INPUT' && ['range', 'color'].includes(target.type)) beginHistory();
        }}
      >
        {tab === 'theme' || !single ? (
          tab !== 'theme' && selected.length > 1 ? (
            <div>
              <div className="border-b border-ink-700/70 px-3 py-2.5">
                <p className="text-[12px] font-medium text-paper">{selected.length} layers selected</p>
                <p className="mt-0.5 text-[12px] text-muted">Align, distribute or group the selection. Shift-click adds layers.</p>
              </div>
              <Section title="Align & distribute">
                <div className="grid grid-cols-3 gap-1">
                  {[
                    ['left', 'Left', ArrowLeftToLine],
                    ['center', 'Center', AlignCenter],
                    ['right', 'Right', ArrowRightToLine],
                    ['top', 'Top', ArrowUpToLine],
                    ['middle', 'Middle', AlignCenter],
                    ['bottom', 'Bottom', ArrowDownToLine],
                  ].map((entry) => {
                    const [k, label, Icon] = entry as [string, string, typeof AlignCenter];
                    const I = Icon;
                    return (
                      <Button key={String(k)} size="xs" variant="outline" onClick={() => align(k as 'left')} icon={<I className="h-3 w-3" />}>{label}</Button>
                    );
                  })}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <Button size="xs" variant="outline" onClick={() => distribute('horizontal')}>Distribute H</Button>
                  <Button size="xs" variant="outline" onClick={() => distribute('vertical')}>Distribute V</Button>
                </div>
              </Section>
              <Section title="Selection actions">
                <div className="grid grid-cols-2 gap-1.5">
                  <Button size="xs" variant="outline" onClick={groupSelected} icon={<Layers className="h-3 w-3" />}>Group</Button>
                  <Button size="xs" variant="outline" onClick={duplicateSelected} icon={<Copy className="h-3 w-3" />}>Duplicate</Button>
                  <Button size="xs" variant="outline" onClick={copyStyle} icon={<Copy className="h-3 w-3" />}>Copy style</Button>
                  <Button size="xs" variant="outline" onClick={pasteStyle} icon={<Sparkles className="h-3 w-3" />}>Paste style</Button>
                  <Button size="xs" variant="danger" onClick={deleteSelected} icon={<Trash2 className="h-3 w-3" />} className="col-span-2">Delete selection</Button>
                </div>
              </Section>
              <Section title="Shared appearance">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Fill all</span>
                  <ColorField value={t.palette.accent} onChange={(color) => style({ fill: solid(color) })} className="w-[150px]" />
                </div>
                <Field label="Opacity" className="mt-2"><Slider value={selected[0]?.opacity ?? 1} onChange={(v) => patch({ opacity: v })} min={0} max={1} /></Field>
              </Section>
            </div>
          ) : (
            <ThemeInspector
              theme={t}
              graphic={graphic}
              onThemeMeta={setThemeMeta}
              onFonts={setFonts}
              onPalette={setPaletteColor}
              onGraphicDuration={setGraphicDuration}
              onGraphicBehavior={setGraphicBehavior}
              onFps={setFps}
              onSize={setGraphicSize}
              onName={renameGraphic}
              onKey={setGraphicKey}
              onBackground={setGraphicBackground}
            />
          )
        ) : (
          <>
            <div className="border-b border-ink-700/70 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <input
                  value={single.name}
                  onChange={(e) => updateElement(single.id, { name: e.target.value })}
                  data-layer-name-input
                  title="Rename layer"
                  placeholder="Layer name"
                  className="h-6 min-w-0 flex-1 rounded-[3px] border border-transparent bg-transparent px-1 text-[12px] font-medium text-paper outline-none hover:border-ink-700 focus:border-select/50 focus:bg-ink-850"
                />
                <IconButton label={single.visible ? 'Hide layer' : 'Show layer'} size="xs" onClick={() => toggleVisibility(single.id)}>
                  {single.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-accent" />}
                </IconButton>
                <IconButton label={single.locked ? 'Unlock layer' : 'Lock layer'} size="xs" onClick={() => toggleLock(single.id)}>
                  {single.locked ? <Lock className="h-3 w-3 text-accent" /> : <Unlock className="h-3 w-3" />}
                </IconButton>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[12px] uppercase tracking-[0.08em] text-muted">
                <span>ID {single.id.slice(-8)}</span>
                {single.role && <span>· role {single.role}</span>}
              </div>
            </div>

            <Section title="Transform">
              <div className="grid grid-cols-2 gap-1.5">
                <Field label="X"><NumberField value={single.x} onChange={(v) => patch({ x: v })} /></Field>
                <Field label="Y"><NumberField value={single.y} onChange={(v) => patch({ y: v })} /></Field>
                <Field label="Width"><NumberField value={single.w} onChange={(v) => patch({ w: Math.max(1, v) })} min={1} /></Field>
                <Field label="Height"><NumberField value={single.h} onChange={(v) => patch({ h: Math.max(1, v) })} min={1} /></Field>
                <Field label="Rotation"><NumberField value={single.rotation} onChange={(v) => patch({ rotation: v })} suffix="°" /></Field>
                <Field label="Opacity"><NumberField value={Math.round(single.opacity * 100)} onChange={(v) => patch({ opacity: Math.max(0, Math.min(1, v / 100)) })} min={0} max={100} suffix="%" /></Field>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <Field label="Skew X"><NumberField value={single.skewX ?? 0} onChange={(v) => patch({ skewX: v })} suffix="°" /></Field>
                <Field label="Skew Y"><NumberField value={single.skewY ?? 0} onChange={(v) => patch({ skewY: v })} suffix="°" /></Field>
                <Field label="Scale X"><NumberField value={single.scaleX ?? 1} min={0.05} max={8} step={0.01} onChange={(v) => patch({ scaleX: v })} /></Field>
                <Field label="Scale Y"><NumberField value={single.scaleY ?? 1} min={0.05} max={8} step={0.01} onChange={(v) => patch({ scaleY: v })} /></Field>
                <Field label="Anchor X"><NumberField value={single.anchorX ?? 0.5} min={0} max={1} step={0.01} onChange={(v) => patch({ anchorX: v })} /></Field>
                <Field label="Anchor Y"><NumberField value={single.anchorY ?? 0.5} min={0} max={1} step={0.01} onChange={(v) => patch({ anchorY: v })} /></Field>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Slider value={single.opacity} onChange={(v) => patch({ opacity: v })} min={0} max={1} step={0.01} />
                <span className="w-8 text-right text-[12px] tabular-nums text-muted">{Math.round(single.opacity * 100)}%</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1">
                {[
                  { k: 'left', label: 'L', icon: ArrowLeftToLine },
                  { k: 'center', label: 'C', icon: AlignCenter },
                  { k: 'right', label: 'R', icon: ArrowRightToLine },
                  { k: 'top', label: 'T', icon: ArrowUpToLine },
                  { k: 'middle', label: 'M', icon: AlignCenter },
                  { k: 'bottom', label: 'B', icon: ArrowDownToLine },
                ].map((a) => (
                  <button key={a.k} onClick={() => align(a.k as 'left')} title={`Align ${a.k}`} className="flex h-6 items-center justify-center gap-1 rounded-[3px] border border-ink-700 bg-ink-850 text-[12px] text-muted hover:border-ink-600 hover:text-paper">
                    <a.icon className="h-3 w-3" /> {a.label}
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Appearance">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Fill</span>
                  <Segmented
                    className="w-[168px]"
                    value={filled?.type ?? 'solid'}
                    onChange={(v) => setFillType(v as 'solid' | 'linear' | 'radial')}
                    options={[
                      { value: 'solid', label: 'Solid' },
                      { value: 'linear', label: 'Linear' },
                      { value: 'radial', label: 'Radial' },
                    ]}
                  />
                </div>
                {filled?.type === 'solid' || !filled ? (
                  <ColorField value={paintColor(filled ?? undefined)} onChange={(color) => style({ fill: solid(color) })} />
                ) : (
                  <div className="space-y-2">
                    {filled.type === 'linear' && (
                      <div className="flex items-center gap-2">
                        <Field label="Angle" className="flex-1"><NumberField value={filled.angle} onChange={(v) => style({ fill: { ...filled, angle: v } })} suffix="°" min={-360} max={360} /></Field>
                        <Slider className="mt-3 flex-1" value={filled.angle} min={0} max={360} onChange={(v) => styleLive({ fill: { ...filled, angle: v } })} />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      {filled.stops.map((s) => (
                        <div key={s.id} className="flex items-center gap-1.5">
                          <ColorField value={s.color} onChange={(color) => updateStop(s.id, { color })} className="flex-1" />
                          <NumberField value={Math.round(s.position * 100)} onChange={(v) => updateStop(s.id, { position: Math.max(0, Math.min(1, v / 100)) })} className="w-[52px]" suffix="%" min={0} max={100} />
                          <IconButton label="Remove stop" size="xs" onClick={() => filled.stops.length > 2 && style({ fill: { ...filled, stops: filled.stops.filter((x) => x.id !== s.id) } })}>
                            <Trash2 className="h-3 w-3" />
                          </IconButton>
                        </div>
                      ))}
                      <Button size="xs" variant="ghost" icon={<Plus className="h-3 w-3" />} onClick={addStop}>Add stop</Button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5">
                  <div>
                    <p className="text-[12px] font-medium text-paper">Dynamic team colour</p>
                    <p className="text-[9px] leading-snug text-muted">Off keeps this layer's palette colours fixed in live output.</p>
                  </div>
                  <Switch checked={single.dynamicColor !== false} onChange={(v) => patch({ dynamicColor: v })} />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Corner radius</span>
                  <button onClick={() => setRadiiLinked((v) => !v)} className="flex items-center gap-1 text-[12px] text-muted hover:text-paper" title={radiiLinked ? 'Independent corners' : 'Link corners'}>
                    {radiiLinked ? <Link2 className="h-3 w-3" /> : <Unlink className="h-3 w-3" />}
                    {radiiLinked ? 'linked' : 'independent'}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {radii.map((r, i) => (
                    <NumberField
                      key={i}
                      value={r}
                      min={0}
                      max={Math.min(single.w, single.h) / 2}
                      onChange={(v) => {
                        const next = [...radii] as [number, number, number, number];
                        if (radiiLinked) next.fill(v);
                        else next[i] = v;
                        style({ radii: next });
                      }}
                    />
                  ))}
                </div>

                {(single.type === 'rect' || single.type === 'circle' || single.type === 'ellipse' || single.type === 'triangle' || single.type === 'polygon' || single.type === 'path') && (
                  <p className="rounded-[4px] border border-dashed border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] leading-snug text-muted">
                    Double-click this shape on the canvas to edit its points. Select a point, then drag the round handles to bend the lines into curves. Edited shapes become SVG paths.
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Strokes</span>
                  <Button size="xs" variant="ghost" icon={<Plus className="h-3 w-3" />} onClick={() => style({ strokes: [...strokes, { id: uid('stroke'), color: t.palette.accent, width: 2 }] })}>Add</Button>
                </div>
                {strokes.map((s, i) => (
                  <div key={s.id} className="flex items-center gap-1.5">
                    <ColorField value={s.color} onChange={(color) => style({ strokes: strokes.map((x) => (x.id === s.id ? { ...x, color } : x)) })} className="flex-1" />
                    <NumberField value={s.width} min={0} max={40} onChange={(v) => style({ strokes: strokes.map((x) => (x.id === s.id ? { ...x, width: v } : x)) })} className="w-[50px]" suffix="px" />
                    <IconButton label="Remove stroke" size="xs" onClick={() => style({ strokes: strokes.filter((x) => x.id !== s.id) })}>
                      <Trash2 className="h-3 w-3" />
                    </IconButton>
                    {i === 0 && <span className="text-[12px] uppercase text-muted">main</span>}
                  </div>
                ))}
                {strokes.length > 1 && <p className="text-[12px] leading-snug text-muted">Strokes after the first render as inset rules while preserving the element fill.</p>}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Shadow</span>
                  {single.style.shadow ? (
                    <button onClick={() => style({ shadow: null })} className="text-[12px] text-[#b42318] hover:text-[#8f1c12]">remove</button>
                  ) : (
                    <button onClick={() => style({ shadow: { x: 0, y: 18, blur: 40, spread: -8, color: 'rgba(0,0,0,0.6)' } })} className="text-[12px] text-select hover:text-paper">+ add</button>
                  )}
                </div>
                {single.style.shadow && (
                  <div className="grid grid-cols-4 gap-1">
                    <Field label="X"><NumberField value={single.style.shadow.x} onChange={(v) => style({ shadow: { ...single.style.shadow!, x: v } })} /></Field>
                    <Field label="Y"><NumberField value={single.style.shadow.y} onChange={(v) => style({ shadow: { ...single.style.shadow!, y: v } })} /></Field>
                    <Field label="Blur"><NumberField value={single.style.shadow.blur} min={0} onChange={(v) => style({ shadow: { ...single.style.shadow!, blur: v } })} /></Field>
                    <Field label="Spread"><NumberField value={single.style.shadow.spread} onChange={(v) => style({ shadow: { ...single.style.shadow!, spread: v } })} /></Field>
                    <div className="col-span-4"><ColorField value={single.style.shadow.color} onChange={(color) => style({ shadow: { ...single.style.shadow!, color } })} /></div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Glow</span>
                  {single.style.glow ? (
                    <button onClick={() => style({ glow: null })} className="text-[12px] text-[#b42318]">remove</button>
                  ) : (
                    <button onClick={() => style({ glow: { blur: 28, color: t.palette.glow, opacity: 0.5 } })} className="text-[12px] text-select">+ add</button>
                  )}
                </div>
                {single.style.glow && (
                  <div className="flex items-center gap-1.5">
                    <ColorField value={single.style.glow.color} onChange={(color) => style({ glow: { ...single.style.glow!, color } })} className="flex-1" />
                    <NumberField value={single.style.glow.blur} min={0} max={120} onChange={(v) => style({ glow: { ...single.style.glow!, blur: v } })} className="w-[70px]" suffix="px" />
                  </div>
                )}

                <Field label="Blur"><div className="flex items-center gap-2"><Slider value={single.style.blur ?? 0} min={0} max={40} step={0.5} onChange={(v) => styleLive({ blur: v })} /><span className="w-7 text-right text-[12px] tabular-nums text-muted">{single.style.blur ?? 0}</span></div></Field>

                <Field label="Clip path" hint="CSS polygon / inset">
                  <Input
                    value={single.style.clipPath ?? ''}
                    placeholder="none"
                    onChange={(e) => style({ clipPath: e.target.value || undefined })}
                    className="font-mono text-[12px]"
                  />
                </Field>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    ['', 'None'],
                    ['polygon(0 0,100% 0,90% 100%,0 100%)', 'Slant'],
                    ['polygon(50% 0,100% 50%,50% 100%,0 50%)', 'Diamond'],
                    ['inset(0 0 18% 0 round 6px)', 'Cut'],
                  ].map(([clip, label]) => (
                    <button key={label} onClick={() => style({ clipPath: clip || undefined })} className="h-6 rounded-[3px] border border-ink-700 bg-ink-850 text-[12px] text-muted hover:text-paper">
                      {label}
                    </button>
                  ))}
                </div>
                <Field label="Blend mode">
                  <Select value={single.style.blendMode ?? 'normal'} onChange={(e) => style({ blendMode: e.target.value })}>
                    {['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'color-dodge', 'difference'].map((m) => <option key={m}>{m}</option>)}
                  </Select>
                </Field>
              </div>
            </Section>

            <Section title="Visibility">
              <Field label="Show only if" hint="data path">
                <Input
                  value={single.showIf ?? ''}
                  placeholder="batter.onStrike"
                  list="show-if-paths"
                  onChange={(e) => patch({ showIf: e.target.value.trim() || undefined })}
                  className="font-mono text-[12px]"
                />
                <datalist id="show-if-paths">
                  <option value="batter.onStrike" />
                  <option value="nonStriker.onStrike" />
                  <option value="match.target" />
                  <option value="batting.team" />
                  <option value="bowling.team" />
                </datalist>
              </Field>
              <p className="mt-1 text-[9px] leading-relaxed text-muted">
                Each layer checks this path independently. Two arrows both set to <code className="text-select">batter.onStrike</code> will both show — keep the condition on the striker arrow and delete the duplicate, or set the other to <code className="text-select">nonStriker.onStrike</code>.
              </p>
              <Field label="On value change" hint="live text">
                <Select
                  value={single.liveAnim ?? 'none'}
                  onChange={(e) => patch({ liveAnim: e.target.value as 'none' | 'flash' | 'pop' })}
                >
                  <option value="none">None</option>
                  <option value="pop">Pop</option>
                  <option value="flash">Flash</option>
                </Select>
              </Field>
              {single.clip && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => patch({ clip: undefined })}
                  className="w-full"
                  title="Remove the time clip so the layer stays visible for the whole graphic"
                >
                  Clear time clip
                </Button>
              )}
              <p className="mt-2 text-[10.5px] leading-snug text-muted">
                Hides the layer when the value is false, 0 or empty. For the striker triangle use <span className="font-mono">batter.onStrike</span>.
                On value change animates only when this layer's resolved text actually changes.
              </p>
            </Section>

            {single.type === 'this-over' && (
              <Section title="This over">
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label="Max balls">
                    <NumberField
                      value={single.over?.max ?? 6}
                      min={1}
                      max={10}
                      onChange={(v) => patch({ over: { ...single.over, max: v } })}
                    />
                  </Field>
                  <Field label="Chip size">
                    <NumberField
                      value={single.over?.size ?? 18}
                      min={10}
                      max={48}
                      onChange={(v) => patch({ over: { ...single.over, size: v } })}
                      suffix="px"
                    />
                  </Field>
                  <Field label="Gap">
                    <NumberField
                      value={single.over?.gap ?? 7}
                      min={0}
                      max={24}
                      onChange={(v) => patch({ over: { ...single.over, gap: v } })}
                      suffix="px"
                    />
                  </Field>
                  <Field label="Align">
                    <Segmented
                      value={single.over?.align ?? 'left'}
                      onChange={(v) => patch({ over: { ...single.over, align: v as 'left' } })}
                      options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]}
                    />
                  </Field>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <Switch
                    label="Show label"
                    checked={Boolean(single.over?.showLabel)}
                    onChange={(v) => patch({ over: { ...single.over, showLabel: v } })}
                  />
                </div>
                {single.over?.showLabel && (
                  <Field label="Label">
                    <Input
                      value={single.over?.label ?? 'THIS OVER'}
                      onChange={(e) => patch({ over: { ...single.over, label: e.target.value } })}
                    />
                  </Field>
                )}
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <Field label="Chip fill">
                    <ColorField
                      value={single.over?.chipColor ?? defaultChipFill}
                      onChange={(chipColor) => patch({ over: { ...single.over, chipColor } })}
                    />
                  </Field>
                  <Field label="Chip text">
                    <ColorField
                      value={single.over?.chipInk ?? defaultChipInk}
                      onChange={(chipInk) => patch({ over: { ...single.over, chipInk } })}
                    />
                  </Field>
                  <Field label="Boundary">
                    <ColorField
                      value={single.over?.boundaryColor ?? '#F0A93C'}
                      onChange={(boundaryColor) => patch({ over: { ...single.over, boundaryColor } })}
                    />
                  </Field>
                  <Field label="Wicket">
                    <ColorField
                      value={single.over?.wicketColor ?? '#C4544F'}
                      onChange={(wicketColor) => patch({ over: { ...single.over, wicketColor } })}
                    />
                  </Field>
                  <Field label="Extra" className="col-span-2">
                    <ColorField
                      value={single.over?.extraColor ?? '#E8A317'}
                      onChange={(extraColor) => patch({ over: { ...single.over, extraColor } })}
                    />
                  </Field>
                </div>
                <p className="mt-2 rounded-[3px] border border-select/20 bg-select/5 px-1.5 py-1 text-[10.5px] leading-snug text-select/80">
                  The editor shows sample balls. CrikApp/OBS replace them with the live over and hide the row at 0.0.
                  Faint <span className="font-mono">1</span>/dot chips? Set <strong>Chip fill</strong> and <strong>Chip text</strong> here — defaults follow the theme's light/dark palette. Select the THIS OVER layer itself, not the parent group.
                </p>
              </Section>
            )}

            {single.type === 'text' && (
              <Section title="Typography">
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label="Typeface" className="col-span-2">
                    <Select value={single.style.fontFamily ?? t.fonts.body} onChange={(e) => style({ fontFamily: e.target.value })}>
                      {FONTS.map((f) => <option key={f}>{f}</option>)}
                    </Select>
                  </Field>
                  <Field label="Size"><NumberField value={single.style.fontSize ?? 24} min={4} max={600} onChange={(v) => style({ fontSize: v })} suffix="px" /></Field>
                  <Field label="Weight">
                    <Select value={single.style.fontWeight ?? 500} onChange={(e) => style({ fontWeight: Number(e.target.value) })}>
                      {[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
                    </Select>
                  </Field>
                  <Field label="Line height"><NumberField value={single.style.lineHeight ?? 1.08} step={0.01} min={0.5} max={3} onChange={(v) => style({ lineHeight: v })} /></Field>
                  <Field label="Tracking"><NumberField value={single.style.letterSpacing ?? 0} step={0.1} min={-20} max={80} onChange={(v) => style({ letterSpacing: v })} suffix="px" /></Field>
                  <Field label="Align" className="col-span-2">
                    <Segmented value={single.style.textAlign ?? 'left'} onChange={(v) => style({ textAlign: v as 'left' })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
                  </Field>
                  <Field label="Colour" className="col-span-2"><ColorField value={single.style.color ?? '#ffffff'} onChange={(color) => style({ color })} /></Field>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <Switch label="Uppercase" checked={(single.style.textTransform ?? 'uppercase') === 'uppercase'} onChange={(v) => style({ textTransform: v ? 'uppercase' : 'none' })} />
                  <Switch label="Italic" checked={single.style.fontStyle === 'italic'} onChange={(v) => style({ fontStyle: v ? 'italic' : 'normal' })} />
                </div>
              </Section>
            )}

            {(single.type === 'text' || single.type === 'image' || single.type === 'path' || single.type === 'svg') && (
              <Section title="Content">
                {single.type === 'text' ? (
                  <>
                    <Field label="Text"><Textarea value={single.text ?? ''} onChange={(e) => patch({ text: e.target.value })} /></Field>
                    <Field label="Data binding" hint="resolves live">
                      <Input list="cms-bindings" value={single.bind ?? ''} placeholder="e.g. home.score" onChange={(e) => patch({ bind: e.target.value || undefined })} className="font-mono text-[12px]" />
                    </Field>
                    <datalist id="cms-bindings">
                      {BINDS.flatMap(([, items]) => items as string[]).map((b) => <option key={b} value={b} />)}
                    </datalist>
                    {single.bind && <p className="rounded-[3px] border border-select/20 bg-select/5 px-1.5 py-1 text-[12px] leading-snug text-select/80">This layer is data-bound. The binding overrides literal text; clear it to type a free value.</p>}
                    <div className="mt-1 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1.5">
                      <p className="text-[12px] uppercase tracking-[0.08em] text-muted">Resolved</p>
                      <p className="mt-0.5 break-words font-mono text-[12px] text-select">{resolveBind(previewData, single.bind) != null ? String(resolveBind(previewData, single.bind)) : elementText(single, previewData) || '—'}</p>
                    </div>
                  </>
                ) : single.type === 'image' ? (
                  <>
                    <Field label="Image source">
                      <Textarea value={single.src ?? ''} onChange={(e) => patch({ src: e.target.value })} className="font-mono text-[12px]" />
                    </Field>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Button size="xs" variant="outline" icon={<Upload className="h-3 w-3" />} onClick={() => fileRef.current?.click()}>Replace image</Button>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => patch({ src: String(reader.result) });
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <Field label="SVG path data" hint="M / C / L / Z">
                      <Textarea value={single.pathData ?? ''} onChange={(e) => patch({ pathData: e.target.value })} className="min-h-[96px] font-mono text-[12px]" />
                    </Field>
                    <p className="mt-1 text-[12px] leading-relaxed text-muted">Uses a <code className="text-select">viewBox</code> equal to the layer width and height. Fill uses the Appearance fill; strokes use the stroke stack.</p>
                  </>
                )}
              </Section>
            )}

            <Section title="Animation" action={<Badge tone={track ? 'accent' : 'neutral'}>{track ? `${track.keyframes.length} keys` : 'none'}</Badge>}>
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Button size="xs" variant="primary" icon={<KeyRound className="h-3 w-3" />} onClick={() => addKeyframe(single.id)}>Key at {playhead.toFixed(2)}s</Button>
                  <Select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      applyAnimationPreset(e.target.value, single.id);
                      toast('Preset applied', ANIMATION_PRESETS.find((p) => p.id === e.target.value)?.name ?? '');
                      e.target.value = '';
                    }}
                    className="h-6 flex-1 text-[12px]"
                  >
                    <option value="">Apply preset…</option>
                    {ANIMATION_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    icon={<Play className="h-3 w-3" />}
                    disabled={!track}
                    onClick={() => requestPreview([single.id])}
                    className="flex-1"
                  >
                    Preview motion
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    icon={<ArrowDownToLine className="h-3 w-3" />}
                    onClick={applyOutro}
                    className="flex-1"
                    title="Add a clean fade-out at the end"
                  >
                    Clean out
                  </Button>
                </div>
                {track ? (
                  <div className="space-y-1">
                    {[...track.keyframes].sort((a, b) => a.time - b.time).map((k) => (
                      <div
                        key={k.id}
                        onClick={() => {
                          setSelectedKeyframe({ trackId: track.id, keyId: k.id, elementId: single.id });
                          setPlayhead(k.time);
                        }}
                        className={cn(
                          'flex cursor-pointer items-center gap-1 rounded-[3px] border px-1.5 py-1',
                          selectedKeyframe?.keyId === k.id ? 'border-select/60 bg-select/10' : 'border-ink-700 bg-ink-850',
                        )}
                      >
                        <span className="h-2 w-2 rotate-45 border border-white/30 bg-select" />
                        <NumberField value={k.time} step={0.05} min={0} max={graphic?.duration ?? 10} onChange={(v) => updateKeyframe(track.id, k.id, { time: v })} className="w-[58px]" suffix="s" />
                        <Select value={k.easing} onChange={(e) => updateKeyframe(track.id, k.id, { easing: e.target.value as EasingName })} className="h-6 flex-1 text-[12px]">
                          {EASINGS.map((e) => <option key={e} value={e}>{e}</option>)}
                        </Select>
                        <IconButton label="Delete keyframe" size="xs" onClick={(e) => { e.stopPropagation(); deleteKeyframe(track.id, k.id); }}><Trash2 className="h-3 w-3" /></IconButton>
                      </div>
                    ))}
                    {(() => {
                      const active = (selectedKeyframe?.trackId === track.id
                        ? track.keyframes.find((k) => k.id === selectedKeyframe.keyId)
                        : null) ?? [...track.keyframes].sort((a, b) => a.time - b.time)[0];
                      if (!active) return null;
                      const props = active.props;
                      const setProp = (key: 'x' | 'y' | 'w' | 'h' | 'rotation' | 'scale' | 'scaleX' | 'scaleY' | 'skewX' | 'skewY' | 'opacity' | 'blur', value: number) =>
                        updateKeyframe(track.id, active.id, { props: { ...props, [key]: value } });
                      return (
                        <div className="rounded-[4px] border border-ink-700 bg-ink-850 p-2">
                          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                            Keyframe values · {active.time.toFixed(2)}s
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            <Field label="X"><NumberField value={props.x ?? single.x} onChange={(v) => setProp('x', v)} /></Field>
                            <Field label="Y"><NumberField value={props.y ?? single.y} onChange={(v) => setProp('y', v)} /></Field>
                            <Field label="Width"><NumberField value={props.w ?? single.w} min={1} onChange={(v) => setProp('w', v)} /></Field>
                            <Field label="Height"><NumberField value={props.h ?? single.h} min={1} onChange={(v) => setProp('h', v)} /></Field>
                            <Field label="Rotation"><NumberField value={props.rotation ?? single.rotation} min={-360} max={360} step={1} onChange={(v) => setProp('rotation', v)} suffix="°" /></Field>
                            <Field label="Scale"><NumberField value={props.scale ?? 1} min={0.05} max={4} step={0.01} onChange={(v) => setProp('scale', v)} /></Field>
                            <Field label="Scale X"><NumberField value={props.scaleX ?? props.scale ?? 1} min={0.05} max={8} step={0.01} onChange={(v) => setProp('scaleX', v)} /></Field>
                            <Field label="Scale Y"><NumberField value={props.scaleY ?? props.scale ?? 1} min={0.05} max={8} step={0.01} onChange={(v) => setProp('scaleY', v)} /></Field>
                            <Field label="Skew X"><NumberField value={props.skewX ?? 0} min={-180} max={180} step={1} onChange={(v) => setProp('skewX', v)} suffix="°" /></Field>
                            <Field label="Skew Y"><NumberField value={props.skewY ?? 0} min={-180} max={180} step={1} onChange={(v) => setProp('skewY', v)} suffix="°" /></Field>
                            <Field label="Opacity"><NumberField value={props.opacity ?? 1} min={0} max={1} step={0.01} onChange={(v) => setProp('opacity', v)} /></Field>
                            <Field label="Blur"><NumberField value={props.blur ?? 0} min={0} max={60} step={1} onChange={(v) => setProp('blur', v)} suffix="px" /></Field>
                          </div>
                          <p className="mt-1.5 text-[10px] leading-snug text-muted">
                            Click a key above to edit it. Values apply only at that time.
                          </p>
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-1">
                      <Button size="xs" variant="ghost" icon={<Copy className="h-3 w-3" />} onClick={() => copyKeyframes(single.id)}>Copy keys</Button>
                      <Button size="xs" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={() => pasteKeyframes(single.id)}>Paste</Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[12px] leading-relaxed text-muted">No motion on this layer. Add a keyframe or apply a preset; both are editable in the timeline.</p>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label="Duration"><NumberField value={graphic?.duration ?? 4} min={0.2} max={60} step={0.1} onChange={setGraphicDuration} suffix="s" /></Field>
                  <Field label="Frame rate"><Select value={graphic?.fps ?? 60} onChange={(e) => setFps(Number(e.target.value))}>{[24, 25, 30, 50, 60].map((f) => <option key={f} value={f}>{f} fps</option>)}</Select></Field>
                </div>
              </div>
            </Section>

            <Section title="All-time animation" action={<Badge tone={single.loop ? 'accent' : 'neutral'}>{single.loop ? single.loop.kind : 'off'}</Badge>}>
              <div className="space-y-2">
                <Field label="Loop preset" hint="runs continuously">
                  <Select
                    value={single.loop?.kind ?? ''}
                    onChange={(e) => setElementLoop((e.target.value || null) as LoopKind | null)}
                    className="h-6 text-[12px]"
                  >
                    <option value="">None</option>
                    {LOOP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </Field>
                {single.loop && (
                  <Field label="Cycle length">
                    <NumberField
                      value={single.loop.duration}
                      min={0.4}
                      max={60}
                      step={0.1}
                      onChange={(v) => single.loop && setElementLoop(single.loop.kind, v)}
                      suffix="s"
                    />
                  </Field>
                )}
                <div className="grid grid-cols-3 gap-1">
                  {LOOP_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setElementLoop(p.id)}
                      title={p.description}
                      className={cn(
                        'rounded-[3px] border px-1 py-1 text-[12px] transition-colors',
                        single.loop?.kind === p.id
                          ? 'border-accent/60 bg-accent/15 text-select'
                          : 'border-ink-700 bg-ink-850 text-muted hover:border-ink-600 hover:text-paper',
                      )}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <p className="text-[9px] leading-relaxed text-muted">
                  Loops keep animating for as long as the layer is on screen, independent of the timeline. Set the graphic behavior to <span className="text-select">persistent</span> if it should stay up in OBS.
                  {single.loop ? ` ${LOOP_PRESETS.find((p) => p.id === single.loop?.kind)?.description ?? ''}` : ''}
                </p>
                {single.loop && (
                  <Button size="xs" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={() => setElementLoop(null)} className="w-full">
                    Remove loop
                  </Button>
                )}
              </div>
            </Section>

            <Section title="Arrange">
              <div className="grid grid-cols-2 gap-1.5">
                <Button size="xs" variant="outline" onClick={groupSelected} disabled={selected.length < 2} icon={<Layers className="h-3 w-3" />}>Group</Button>
                <Button size="xs" variant="outline" onClick={ungroupSelected} disabled={single.type !== 'group'} icon={<Layers className="h-3 w-3" />}>Ungroup</Button>
                <Button size="xs" variant="outline" onClick={duplicateSelected} icon={<Copy className="h-3 w-3" />}>Duplicate</Button>
                <Button size="xs" variant="outline" onClick={deleteSelected} icon={<Trash2 className="h-3 w-3" />}>Delete</Button>
                <Button size="xs" variant="outline" onClick={() => nudgeLayer(single.id, 1)} icon={<ChevronUp className="h-3 w-3" />}>Forward</Button>
                <Button size="xs" variant="outline" onClick={() => nudgeLayer(single.id, -1)} icon={<ChevronDown className="h-3 w-3" />}>Backward</Button>
                <Button size="xs" variant="outline" onClick={copyStyle} icon={<Copy className="h-3 w-3" />}>Copy style</Button>
                <Button size="xs" variant="outline" onClick={pasteStyle} icon={<Sparkles className="h-3 w-3" />}>Paste style</Button>
              </div>
            </Section>
          </>
        )}
      </div>

      <Modal
        open={specOpen}
        onClose={() => setSpecOpen(false)}
        title="Add element from spec"
        description="Paste a text or shape definition and create the layer."
        width="max-w-[520px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSpecOpen(false)}>Close</Button>
            <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={createFromSpec} disabled={!specResult?.element}>
              Create element
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <Textarea
            autoFocus
            rows={8}
            value={specText}
            onChange={(e) => setSpecText(e.target.value)}
            placeholder={SPEC_EXAMPLE}
            className="min-h-[150px] font-mono text-[11px] leading-relaxed"
            spellCheck={false}
          />
          <div className="flex items-center justify-between">
            <button onClick={() => setSpecText(SPEC_EXAMPLE)} className="text-[11px] text-muted hover:text-paper">
              Use example
            </button>
            <span className="text-[11px] text-muted">Text · Rectangle · Circle · Line · Polygon…</span>
          </div>
          {specResult?.element ? (
            <div className="rounded-[5px] border border-ink-700 bg-ink-900/60 p-2.5">
              <p className="text-[12px] font-medium text-paper">
                {specResult.element.name} <span className="font-normal text-muted">· {specResult.typeLabel}</span>
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-muted">
                X {specResult.element.x} · Y {specResult.element.y} · W {specResult.element.w} · H {specResult.element.h}
              </p>
              <p className="text-[11px] text-muted">
                {specResult.element.type === 'text' ? (
                  <>Text “{specResult.element.text}” · {specResult.element.style.fontFamily} {specResult.element.style.fontSize} · {specResult.element.style.fontWeight} · {specResult.element.style.color} · {specResult.element.style.textAlign}</>
                ) : (
                  <>Fill {paintColor(specResult.element.style.fill)} · {specResult.element.style.strokes?.[0] ? `Stroke ${specResult.element.style.strokes[0].color}` : 'No stroke'}{specResult.element.style.radii?.[0] ? ` · Radius ${specResult.element.style.radii[0]}` : ''}{specResult.element.style.clipPath ? ' · Clip path' : ''}{specResult.element.style.shadow ? ` · Shadow Y${specResult.element.style.shadow.y} B${specResult.element.style.shadow.blur}` : ''}</>
                )}
              </p>
            </div>
          ) : specText.trim() ? (
            <p className="rounded-[4px] border border-[#b42318]/30 bg-[#b42318]/10 px-2 py-1.5 text-[11px] text-[#fca5a5]">
              {specResult?.error ?? 'Could not parse this spec.'}
            </p>
          ) : null}
        </div>
      </Modal>
    </aside>
  );
}

function ThemeInspector({
  theme,
  graphic,
  onThemeMeta,
  onFonts,
  onPalette,
  onGraphicDuration,
  onGraphicBehavior,
  onFps,
  onSize,
  onName,
  onKey,
  onBackground,
}: {
  theme: Theme;
  graphic?: Graphic;
  onThemeMeta: (patch: Partial<Theme>) => void;
  onFonts: (patch: Partial<Theme['fonts']>) => void;
  onPalette: (key: keyof Theme['palette'], color: string) => void;
  onGraphicDuration: (n: number) => void;
  onGraphicBehavior: (behavior: 'persistent' | 'one-shot') => void;
  onFps: (n: number) => void;
  onSize: (w: number, h: number) => void;
  onName: (key: string, name: string) => void;
  onKey: (key: string, nextKey: string) => void;
  onBackground: (b: Graphic['background']) => void;
}) {
  const [keyDraft, setKeyDraft] = useState(graphic?.key ?? '');
  useEffect(() => {
    setKeyDraft(graphic?.key ?? '');
  }, [graphic?.key]);

  const commitKey = () => {
    if (!graphic) return;
    const next = normalizeGraphicKey(keyDraft);
    if (!next) {
      setKeyDraft(graphic.key);
      return;
    }
    if (next === graphic.key) {
      setKeyDraft(next);
      return;
    }
    if (theme.graphics.some((g) => g.key === next)) {
      toast('Template ID already used', `Another graphic already uses “${next}”.`, 'error');
      setKeyDraft(graphic.key);
      return;
    }
    onKey(graphic.key, next);
    setKeyDraft(next);
  };

  return (
    <div>
      <div className="border-b border-ink-700/70 px-3 py-2.5">
        <p className="text-[12px] font-medium text-paper">Theme identity</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">Editing these tokens recolours every graphic that uses them.</p>
      </div>
      <Section title="Metadata">
        <div className="space-y-2">
          <Field label="Name"><Input value={theme.name} onChange={(e) => onThemeMeta({ name: e.target.value })} /></Field>
          <Field label="Tagline"><Input value={theme.tagline} onChange={(e) => onThemeMeta({ tagline: e.target.value })} /></Field>
          <Field label="Description"><Textarea value={theme.description} onChange={(e) => onThemeMeta({ description: e.target.value })} className="min-h-[80px] text-[12px]" /></Field>
          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Author"><Input value={theme.author} onChange={(e) => onThemeMeta({ author: e.target.value })} /></Field>
            <Field label="Version"><Input value={theme.version} onChange={(e) => onThemeMeta({ version: e.target.value })} className="font-mono" /></Field>
            <Field label="License" className="col-span-2">
              <Select value={theme.license} onChange={(e) => onThemeMeta({ license: e.target.value as Theme['license'] })}>
                {['CC-BY-4.0', 'Commercial', 'Extended Commercial'].map((l) => <option key={l}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Price" className="col-span-2"><NumberField value={theme.price} min={0} onChange={(v) => onThemeMeta({ price: v })} suffix="$" /></Field>
          </div>
        </div>
      </Section>
      <Section title="Palette">
        <div className="space-y-1.5">
          {(Object.keys(theme.palette) as Array<keyof Theme['palette']>).map((key) => (
            <div key={key} className="flex items-center gap-2">
              <span className="w-[52px] text-[12px] uppercase tracking-[0.06em] text-muted">{key}</span>
              <ColorField value={theme.palette[key]} onChange={(color) => onPalette(key, color)} className="flex-1" />
            </div>
          ))}
        </div>
        <p className="text-[9px] leading-relaxed text-muted">
          Live output blends this palette with the two team colours, so accent and panel slots follow the kits on air.
        </p>
      </Section>
      <Section title="Broadcast type">
        <div className="space-y-2">
          {(['display', 'body', 'numeric'] as const).map((key) => (
            <Field key={key} label={key}>
              <Select value={theme.fonts[key]} onChange={(e) => onFonts({ [key]: e.target.value })}>
                {FONTS.map((f) => <option key={f}>{f}</option>)}
              </Select>
            </Field>
          ))}
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-muted">
          Display styles headlines and names, body styles labels and support copy, numeric styles scores and stats. Changing a role restyles text layers still using that role's font; layers with a custom font stay untouched.
        </p>
      </Section>
      {graphic && (
        <Section title={`Graphic · ${graphic.name}`}>
          <div className="space-y-2">
            <Field label="Name">
              <Input value={graphic.name} onChange={(e) => onName(graphic.key, e.target.value)} />
            </Field>
            <Field label="Template ID" hint="stable key">
              <div className="flex gap-1.5">
                <Input
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  onBlur={commitKey}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitKey();
                    }
                  }}
                  className="font-mono"
                />
                <Button size="xs" variant="outline" onClick={commitKey}>Apply</Button>
              </div>
            </Field>
            <Field label="CrikApp event template">
              <Select
                value={STANDARD_TEMPLATE_KEYS.includes(graphic.key) ? graphic.key : ''}
                onChange={(e) => {
                  const next = e.target.value;
                  if (!next) return;
                  if (theme.graphics.some((g) => g.key === next && g.key !== graphic.key)) {
                    toast('Template ID already used', `Another graphic already uses “${next}”.`, 'error');
                    return;
                  }
                  onKey(graphic.key, next);
                }}
              >
                <option value="">Custom ID…</option>
                {STANDARD_TEMPLATE_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {GRAPHIC_LABELS[key as keyof typeof GRAPHIC_LABELS]} — {key}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="text-[8.5px] leading-relaxed text-muted">
              Use standard IDs such as <code>event-six</code>, <code>event-four</code>, <code>event-wicket</code> and <code>event-milestone</code> so CrikApp fires the right graphic straight from scoring.
            </p>
            <Field label="On-screen behavior" hint={graphicBehavior(graphic) === 'persistent' ? 'constant' : 'one-time'}>
              <Select value={graphicBehavior(graphic)} onChange={(e) => onGraphicBehavior(e.target.value as 'persistent' | 'one-shot')}>
                <option value="one-shot">One-time overlay</option>
                <option value="persistent">Constant on screen</option>
              </Select>
            </Field>
            <p className="text-[8.5px] leading-relaxed text-muted">
              {graphicBehavior(graphic) === 'one-shot'
                ? `Plays once and exits at ${graphic.duration.toFixed(1)}s. It will not return until cued again.`
                : 'Stays on screen after its entrance until hidden or replaced.'}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <Field label={graphicBehavior(graphic) === 'one-shot' ? 'On-screen duration' : 'Timeline length'}><NumberField value={graphic.duration} min={0.2} max={60} step={0.1} onChange={onGraphicDuration} suffix="s" /></Field>
              <Field label="FPS"><Select value={graphic.fps} onChange={(e) => onFps(Number(e.target.value))}>{[24, 25, 30, 50, 60].map((f) => <option key={f} value={f}>{f} fps</option>)}</Select></Field>
            </div>
            <Field label="Canvas preset">
              <Select
                value={['1920x1080', '1280x720', '3840x2160', '1080x1920', '1080x1080'].includes(`${graphic.width}x${graphic.height}`) ? `${graphic.width}x${graphic.height}` : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'custom') return;
                  const [w, h] = e.target.value.split('x').map(Number);
                  onSize(w, h);
                }}
              >
                <option value="1920x1080">1920 × 1080 · 16:9 Full HD</option>
                <option value="1280x720">1280 × 720 · 16:9 HD</option>
                <option value="3840x2160">3840 × 2160 · 16:9 4K</option>
                <option value="1080x1920">1080 × 1920 · 9:16 Vertical</option>
                <option value="1080x1080">1080 × 1080 · 1:1 Square</option>
                <option value="custom">Custom…</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-1.5">
              <Field label="Width"><NumberField value={graphic.width} min={64} max={7680} onChange={(v) => onSize(v, graphic.height)} suffix="px" /></Field>
              <Field label="Height"><NumberField value={graphic.height} min={64} max={7680} onChange={(v) => onSize(graphic.width, v)} suffix="px" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Field label="Elements"><Input value={`${graphic.elements.length} layers · ${graphic.animations.length} tracks`} readOnly /></Field>
              <Field label="Aspect"><Input value={`${graphic.width}:${graphic.height}`} readOnly /></Field>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Background</span>
              <button
                onClick={() => onBackground(graphic.background ? null : solid(theme.palette.bg))}
                className="text-[12px] text-select"
              >
                {graphic.background ? 'make transparent' : 'add solid'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <ColorField value={paintColor(graphic.background ?? undefined)} onChange={(color) => onBackground(solid(color))} className="flex-1" />
              <Badge tone={graphic.background ? 'neutral' : 'cyan'}>{graphic.background ? 'Filled' : 'Transparent'}</Badge>
            </div>
          </div>
        </Section>
      )}
      <Section title="Package readiness">
        <div className="space-y-1 text-[12px] text-muted">
          <div className="flex justify-between"><span>Graphics</span><span className="tabular-nums text-paper">{theme.graphics.length}</span></div>
          <div className="flex justify-between"><span>Editable layers</span><span className="tabular-nums text-paper">{theme.graphics.reduce((n, g) => n + g.elements.length, 0)}</span></div>
          <div className="flex justify-between"><span>Motion tracks</span><span className="tabular-nums text-paper">{theme.graphics.reduce((n, g) => n + g.animations.length, 0)}</span></div>
          <div className="flex justify-between"><span>Package format</span><span className="font-mono text-[12px] text-paper">cricket-theme-package</span></div>
        </div>
        <p className="mt-2 rounded-[4px] border border-ink-700 bg-ink-850 p-2 text-[12px] leading-relaxed text-muted">
          Export, validation and versioning live in Package Manager. Every graphic in this theme is included in the manifest.
        </p>
      </Section>
    </div>
  );
}
