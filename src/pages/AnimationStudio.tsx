import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronDown,
  Clapperboard,
  Copy,
  Diamond,
  ExternalLink,
  KeyRound,
  Layers,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Save,
  Shapes,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { EasingName, Graphic, GraphicKey, SceneElement } from '@/domain/types';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from '@/domain/types';
import { useShallow } from 'zustand/react/shallow';
import { useBootstrap, findTheme, rememberTheme } from '@/hooks/useStudio';
import { useEditor, activeGraphicOf } from '@/store/editorStore';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { ANIMATION_PRESETS, easeValue, graphicDuration } from '@/domain/animations';
import { graphicBehavior } from '@/domain/motion';
import { FittedStage } from '@/components/FittedStage';
import { Timeline } from '@/components/studio/Timeline';
import { BroadcastBackdrop } from '@/renderer/GraphicsRenderer';
import { api, type BootstrapData } from '@/lib/api';
import { Badge, Button, Field, IconButton, Input, NumberField, Select, Segmented, toast } from '@/components/ui';
import { cn, timecode } from '@/lib/utils';

const EASINGS: EasingName[] = ['power2.out', 'power3.out', 'power4.out', 'power2.inOut', 'back.out(1.7)', 'elastic.out(1,0.5)', 'none', 'steps(4)'];

function EasingCurve({ easing }: { easing: EasingName }) {
  const points = Array.from({ length: 40 }, (_, i) => {
    const t = i / 39;
    return `${t * 100},${100 - easeValue(easing, t) * 100}`;
  }).join(' ');
  return (
    <div className="rounded-[3px] border border-ink-700 bg-ink-900 p-1.5">
      <svg viewBox="0 0 100 100" className="h-[62px] w-full">
        <path d="M0 100 L100 0" stroke="#2a333e" strokeWidth="1" strokeDasharray="2 2" fill="none" />
        {[25, 50, 75].map((v) => <line key={v} x1={v} y1="0" x2={v} y2="100" stroke="#1c232c" strokeWidth="1" />)}
        <polyline points={points} fill="none" stroke="#4cd7ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="text-center text-[8px] uppercase tracking-[0.08em] text-muted">{easing}</p>
    </div>
  );
}

function MotionInspector({ graphic }: { graphic: Graphic }) {
  const selected = useEditor(
    useShallow((s) => {
      const g = activeGraphicOf(s.theme, s.activeGraphicKey);
      return g?.elements.filter((e) => s.selectedIds.includes(e.id)) ?? [];
    }),
  );
  const playhead = useEditor((s) => s.playhead);
  const addKeyframe = useEditor((s) => s.addKeyframe);
  const updateKeyframe = useEditor((s) => s.updateKeyframe);
  const deleteKeyframe = useEditor((s) => s.deleteKeyframe);
  const applyPreset = useEditor((s) => s.applyAnimationPreset);
  const applyInOut = useEditor((s) => s.applyInOut);
  const applyOutro = useEditor((s) => s.applyOutro);
  const copyKeyframes = useEditor((s) => s.copyKeyframes);
  const pasteKeyframes = useEditor((s) => s.pasteKeyframes);
  const setGraphicDuration = useEditor((s) => s.setGraphicDuration);
  const setGraphicBehavior = useEditor((s) => s.setGraphicBehavior);
  const setFps = useEditor((s) => s.setFps);
  const removeTracks = useEditor((s) => s.removeTracks);
  const select = useEditor((s) => s.select);
  const [kfId, setKfId] = useState<string | null>(null);

  const el = selected[0];
  const track = el ? graphic.animations.find((a) => a.elementId === el.id) : undefined;

  useEffect(() => {
    if (!track?.keyframes.length) {
      setKfId(null);
      return;
    }
    if (!kfId || !track.keyframes.some((k) => k.id === kfId)) {
      const nearest = [...track.keyframes].sort((a, b) => Math.abs(a.time - playhead) - Math.abs(b.time - playhead))[0];
      setKfId(nearest?.id ?? null);
    }
  }, [track?.id, track?.keyframes.length, el?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const kf = track?.keyframes.find((k) => k.id === kfId);

  if (!el) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-5 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-700 bg-ink-850"><Sparkles className="h-4 w-4 text-muted" /></div>
        <div>
          <p className="text-[11.5px] font-medium text-paper">Select a layer to author motion</p>
          <p className="mt-1 text-[9.5px] leading-relaxed text-muted">Choose a layer on the left, add a keyframe at the playhead, then tune position, scale, rotation and opacity.</p>
        </div>
        <div className="w-full space-y-1">
          {graphic.animations.slice(0, 6).map((t) => {
            const layer = graphic.elements.find((e) => e.id === t.elementId);
            return (
              <button key={t.id} onClick={() => select([t.elementId])} className="flex w-full items-center gap-2 rounded-[3px] border border-ink-700 bg-ink-850 px-2 py-1 text-left text-[9px] text-muted hover:text-paper">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span className="flex-1 truncate">{layer?.name}</span>
                <span>{t.keyframes.length} keys</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-3">
      <div>
        <p className="text-[11px] font-semibold text-paper">{el.name}</p>
        <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">{el.type} · {graphic.name}</p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="X"><NumberField value={el.x} onChange={(v) => useEditor.getState().updateElement(el.id, { x: v })} /></Field>
        <Field label="Y"><NumberField value={el.y} onChange={(v) => useEditor.getState().updateElement(el.id, { y: v })} /></Field>
        <Field label="Rotation"><NumberField value={el.rotation} onChange={(v) => useEditor.getState().updateElement(el.id, { rotation: v })} suffix="°" /></Field>
        <Field label="Opacity"><NumberField value={Math.round(el.opacity * 100)} onChange={(v) => useEditor.getState().updateElement(el.id, { opacity: v / 100 })} suffix="%" min={0} max={100} /></Field>
      </div>

      <div className="rounded-[4px] border border-ink-700 bg-ink-850 p-2">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Keyframes</span>
          <Button size="xs" variant="primary" icon={<KeyRound className="h-3 w-3" />} onClick={() => addKeyframe(el.id)}>Key</Button>
        </div>
        <div className="mt-1.5 flex items-center gap-1">
          <Button size="xs" variant="outline" className="flex-1" icon={<ArrowRightLeft className="h-3 w-3" />} onClick={() => { applyInOut(); toast('In / Out applied', 'Entrance, hold, exit. Plays once.', 'ok'); }}>In + Out</Button>
          <Button size="xs" variant="ghost" onClick={() => { applyOutro(); toast('Outro added', 'Exit at the end of the timeline.', 'ok'); }}>Out</Button>
        </div>
        {track ? (
          <>
            <div className="mt-1.5 space-y-1">
              {[...track.keyframes].sort((a, b) => a.time - b.time).map((k) => (
                <button
                  key={k.id}
                  onClick={() => setKfId(k.id)}
                  className={cn('flex w-full items-center gap-2 rounded-[3px] border px-1.5 py-1 text-[9px]', k.id === kfId ? 'border-select/40 bg-select/10 text-paper' : 'border-ink-700 bg-ink-900/40 text-muted hover:text-paper')}
                >
                  <span className={cn('h-2 w-2 rotate-45 border border-white/30', k.id === kfId ? 'bg-select' : 'bg-[#c9d3dc]')} />
                  <span className="tabular-nums">{k.time.toFixed(2)}s</span>
                  <span className="ml-auto text-[8px] text-muted">{k.easing}</span>
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <Button size="xs" variant="ghost" icon={<Copy className="h-3 w-3" />} onClick={() => copyKeyframes(el.id)}>Copy</Button>
              <Button size="xs" variant="ghost" icon={<Diamond className="h-3 w-3" />} onClick={() => pasteKeyframes(el.id)}>Paste</Button>
              <Button size="xs" variant="ghost" className="ml-auto text-[#b42318]" icon={<Trash2 className="h-3 w-3" />} onClick={() => { removeTracks([el.id]); setKfId(null); }}>Clear</Button>
            </div>
          </>
        ) : (
          <p className="mt-1.5 text-[9px] leading-relaxed text-muted">No keyframes. Add one at the playhead, or apply a preset below.</p>
        )}
      </div>

      {kf && track && (
        <div className="rounded-[4px] border border-ink-700 bg-ink-850 p-2">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Selected key</span>
            <button onClick={() => { deleteKeyframe(track.id, kf.id); setKfId(null); }} className="text-[8.5px] text-[#b42318] hover:text-[#8f1c12]">delete</button>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <Field label="Time"><NumberField value={kf.time} onChange={(v) => updateKeyframe(track.id, kf.id, { time: Math.max(0, v) })} suffix="s" step={0.05} /></Field>
            <Field label="Easing">
              <Select value={kf.easing} onChange={(e) => updateKeyframe(track.id, kf.id, { easing: e.target.value as EasingName })}>
                {EASINGS.map((e) => <option key={e} value={e}>{e}</option>)}
              </Select>
            </Field>
            <Field label="X"><NumberField value={kf.props.x ?? el.x} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { x: v } })} /></Field>
            <Field label="Y"><NumberField value={kf.props.y ?? el.y} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { y: v } })} /></Field>
            <Field label="Scale"><NumberField value={kf.props.scale ?? 1} step={0.01} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { scale: v } })} /></Field>
            <Field label="Rotation"><NumberField value={kf.props.rotation ?? 0} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { rotation: v } })} suffix="°" /></Field>
            <Field label="Opacity"><NumberField value={Math.round((kf.props.opacity ?? 1) * 100)} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { opacity: v / 100 } })} suffix="%" min={0} max={100} /></Field>
            <Field label="Blur"><NumberField value={kf.props.blur ?? 0} onChange={(v) => updateKeyframe(track.id, kf.id, { props: { blur: v } })} suffix="px" min={0} /></Field>
          </div>
          <div className="mt-1.5"><EasingCurve easing={kf.easing} /></div>
        </div>
      )}

      <div>
        <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Animation presets</p>
        <div className="space-y-1">
          {ANIMATION_PRESETS.slice(0, 7).map((p) => (
            <button
              key={p.id}
              onClick={() => { applyPreset(p.id, el.id); toast('Motion applied', p.name, 'ok'); }}
              className="w-full rounded-[3px] border border-ink-700 bg-ink-850 p-1.5 text-left transition-colors hover:border-accent/40 hover:bg-ink-800"
            >
              <span className="flex items-center justify-between">
                <span className="text-[9.5px] font-medium text-paper">{p.name}</span>
                <span className="text-[8px] tabular-nums text-muted">{p.duration.toFixed(2)}s</span>
              </span>
              <span className="mt-0.5 block truncate text-[8px] text-muted">{p.description}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-ink-700 pt-2">
        <Field label="On-screen behavior" hint={graphicBehavior(graphic) === 'persistent' ? 'holds until hidden' : 'plays once'}>
          <Select
            value={graphicBehavior(graphic)}
            onChange={(event) => setGraphicBehavior(event.target.value as 'persistent' | 'one-shot')}
          >
            <option value="one-shot">One-time overlay</option>
            <option value="persistent">Constant on screen</option>
          </Select>
        </Field>
        <p className="mt-1 text-[8.5px] leading-relaxed text-muted">
          {graphicBehavior(graphic) === 'one-shot'
            ? `Appears, holds, then exits at ${graphic.duration.toFixed(1)}s. It will not return until cued again.`
            : 'Stays on screen after the entrance until you hide it or cue another graphic.'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-1.5 border-t border-ink-700 pt-2">
        <Field label={graphicBehavior(graphic) === 'one-shot' ? 'On-screen duration' : 'Timeline length'}><NumberField value={graphic.duration} onChange={setGraphicDuration} min={0.2} max={60} step={0.1} suffix="s" /></Field>
        <Field label="FPS"><Select value={graphic.fps} onChange={(e) => setFps(Number(e.target.value))}>{[24, 25, 30, 50, 60].map((f) => <option key={f} value={f}>{f}</option>)}</Select></Field>
      </div>
    </div>
  );
}

export function AnimationPage() {
  const { themeId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useBootstrap();
  const source = findTheme(data, themeId);
  const theme = useEditor((s) => s.theme);
  const graphicKey = useEditor((s) => s.activeGraphicKey);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const selectedIds = useEditor((s) => s.selectedIds);
  const dirty = useEditor((s) => s.dirty);
  const savedAt = useEditor((s) => s.savedAt);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const loadTheme = useEditor((s) => s.loadTheme);
  const setActiveGraphic = useEditor((s) => s.setActiveGraphic);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const togglePlaying = useEditor((s) => s.togglePlaying);
  const setPlaying = useEditor((s) => s.setPlaying);
  const applyInOut = useEditor((s) => s.applyInOut);
  const applyOutro = useEditor((s) => s.applyOutro);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const markSaved = useEditor((s) => s.markSaved);
  const select = useEditor((s) => s.select);
  const [saving, setSaving] = useState(false);
  const [leftTab, setLeftTab] = useState<'layers' | 'presets'>('layers');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedGraphicsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!data) return;
    const target = findTheme(data, themeId);
    if (!target) return;
    rememberTheme(target.id);
    const requested = params.get('graphic');
    if (!theme || theme.id !== target.id) {
      loadTheme(target, requested ?? undefined);
    }
    savedGraphicsRef.current = Object.fromEntries(target.graphics.map((g) => [g.key, JSON.stringify(g)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, themeId]);

  const graphic = theme?.graphics.find((g) => g.key === graphicKey) ?? theme?.graphics[0];
  const match = theme ? defaultMatchForTheme(theme.id, data?.matches) : undefined;
  const view = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const stageView = useMemo(() => designView(graphic?.key ?? 'scoreboard', view as Record<string, unknown>), [graphic?.key, view]);

  useEffect(() => {
    if (graphic && params.get('graphic') !== graphic.key) {
      const next = new URLSearchParams(params);
      next.set('graphic', graphic.key);
      setParams(next, { replace: true });
    }
  }, [graphic?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveNow = async (silent = false) => {
    const current = useEditor.getState().theme;
    if (!current) return;
    setSaving(true);
    const snapshot = JSON.stringify(current);
    try {
      const patchGraphics = current.graphics.filter((g) => savedGraphicsRef.current[g.key] !== JSON.stringify(g));
      const removeGraphics = Object.keys(savedGraphicsRef.current).filter((key) => !current.graphics.some((g) => g.key === key));
      const { graphics, ...meta } = current;
      const saved = await api.updateTheme(current.id, {
        ...meta,
        ...(patchGraphics.length ? { patchGraphics } : {}),
        ...(removeGraphics.length ? { removeGraphics } : {}),
      });
      const after = useEditor.getState().theme;
      if (after && JSON.stringify(after) === snapshot) {
        markSaved(saved.updatedAt);
        savedGraphicsRef.current = Object.fromEntries(saved.graphics.map((g) => [g.key, JSON.stringify(g)]));
        qc.setQueryData<BootstrapData>(['bootstrap'], (old) =>
          old ? { ...old, themes: old.themes.map((t) => (t.id === saved.id ? saved : t)) } : old,
        );
        if (!silent) toast('Motion saved', `${current.name} · ${current.graphics.reduce((n, g) => n + g.animations.length, 0)} tracks`, 'ok');
      }
    } catch (err) {
      toast('Save failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!dirty || !theme) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow(true), 1200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [theme, dirty]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveNow();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.code === 'Space' || e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlaying();
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlayhead(Math.min(graphicDuration(graphic ?? { duration: 4 } as Graphic), playhead + 1 / (graphic?.fps ?? 60)));
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlayhead(Math.max(0, playhead - 1 / (graphic?.fps ?? 60)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const animationLayers = useMemo(() => {
    const rows: Array<{ el: SceneElement; depth: number }> = [];
    const walk = (elements: SceneElement[], depth: number) => {
      for (const el of [...elements].reverse()) {
        rows.push({ el, depth });
        if (el.type === 'group' && el.children?.length) walk(el.children, depth + 1);
      }
    };
    if (graphic) walk(graphic.elements, 0);
    return rows;
  }, [graphic?.elements]);

  if (isLoading) {
    return <div className="flex h-full items-center justify-center text-[12px] text-muted"><span className="mr-2 h-4 w-4 animate-spin rounded-full border border-muted border-t-transparent" /> Loading motion document…</div>;
  }
  if (isError || !source || !theme || !graphic) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-5 text-center">
          <p className="text-[13px] text-paper">Motion document unavailable</p>
          <p className="mt-1 text-[10.5px] text-muted">Start the studio API on port 8787, then retry.</p>
          <Button className="mt-3" onClick={() => refetch()}>Retry</Button>
        </div>
      </div>
    );
  }

  if (data?.themeAccess?.[theme.id]?.role === 'viewer') {
    return <Navigate to={`/studio/${theme.id}`} replace />;
  }

  const animatedLayers = graphic.animations.map((t) => ({ track: t, el: graphic.elements.find((e) => e.id === t.elementId) })).filter((x) => x.el);
  const eventKeys = GRAPHIC_KEYS.filter((k) => k.startsWith('event-'));

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-950">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-ink-700/80 bg-ink-900 px-2.5">
        <IconButton label="Back" onClick={() => navigate('/themes')}><ArrowLeft className="h-4 w-4" /></IconButton>
        <div className="flex items-center gap-2">
          <select value={theme.id} onChange={(e) => navigate(`/animation/${e.target.value}?graphic=${graphic.key}`)} className="h-6 max-w-[180px] appearance-none rounded-[3px] border border-transparent bg-transparent px-1 text-[12px] font-medium text-paper outline-none hover:border-ink-700">
            {(data?.themes ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <span className="text-muted">/</span>
          <select value={graphic.key} onChange={(e) => setActiveGraphic(e.target.value)} className="h-6 max-w-[190px] appearance-none rounded-[3px] border border-transparent bg-transparent px-1 text-[11.5px] text-muted outline-none hover:border-ink-700">
            {theme.graphics.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
          </select>
        </div>
        <div className="ml-2 flex items-center gap-0.5 border-l border-ink-700 pl-2">
          <IconButton label="Undo" onClick={undo} disabled={!past}><Undo2 className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!future}><Redo2 className="h-3.5 w-3.5" /></IconButton>
        </div>
        <Badge tone="accent" className="ml-2 hidden md:flex"><Clapperboard className="h-2.5 w-2.5" /> Motion editor</Badge>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="hidden text-[9px] text-muted sm:block">{graphic.animations.length} tracks · {graphic.animations.reduce((n, t) => n + t.keyframes.length, 0)} keyframes · {dirty ? 'unsaved' : savedAt ? 'saved' : 'synced'}</span>
          <Button
            size="sm"
            variant="secondary"
            className="h-7"
            icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
            onClick={() => {
              applyInOut();
              toast('In / Out applied', 'Entrance, hold, exit. Plays once and stops.', 'ok');
            }}
            title="Apply an entrance and an exit to selected layers, or all layers if nothing is selected"
          >
            In + Out
          </Button>
          <Button size="sm" variant="ghost" className="h-7" onClick={() => { applyOutro(); toast('Outro added', 'Selected layers now exit at the end.', 'ok'); }} title="Add or replace the exit animation">Out</Button>
          <span className="hidden items-center gap-1 rounded-[3px] border border-ink-700 px-1.5 py-1 text-[9px] uppercase tracking-[0.06em] text-muted min-[1200px]:flex"><Repeat className="h-3 w-3" /> Plays once</span>
          <IconButton label={playing ? 'Pause (K)' : 'Play (K)'} onClick={togglePlaying}>{playing ? <Pause className="h-3.5 w-3.5 text-live" /> : <Play className="h-3.5 w-3.5" />}</IconButton>
          <Button size="sm" variant="secondary" icon={<Save className="h-3.5 w-3.5" />} onClick={() => void saveNow()} loading={saving}>Save</Button>
          <Button size="sm" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => window.open(`/output/${theme.id}?graphic=${graphic.key}`, '_blank')}>Output</Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[256px] shrink-0 flex-col border-r border-ink-700/80 bg-ink-900">
          <div className="grid grid-cols-2 border-b border-ink-700">
            {[
              ['layers', 'Layers', Layers],
              ['presets', 'Presets', Wand2],
            ].map((entry) => {
              const [id, label, Icon] = entry as [string, string, typeof Layers];
              const I = Icon;
              return (
                <button key={String(id)} onClick={() => setLeftTab(id as 'layers')} className={cn('flex h-9 items-center justify-center gap-1.5 border-b-2 text-[9px] uppercase tracking-[0.06em]', leftTab === id ? 'border-accent text-paper' : 'border-transparent text-muted hover:text-paper')}>
                  <I className="h-3 w-3" /> {label}
                </button>
              );
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {leftTab === 'layers' ? (
              <>
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Graphic layers</span>
                  <span className="text-[8.5px] text-muted">{animationLayers.length}</span>
                </div>
                {animationLayers.map(({ el, depth }, i) => {
                  const track = graphic.animations.find((t) => t.elementId === el.id);
                  return (
                    <button
                      key={el.id}
                      onClick={() => select([el.id])}
                      className={cn(
                        'flex w-full items-center gap-1.5 rounded-[3px] border px-1.5 py-1 text-left text-[9.5px] transition-colors',
                        selectedIds.includes(el.id) ? 'border-select/30 bg-select/10 text-paper' : 'border-transparent text-muted hover:bg-ink-850 hover:text-paper',
                      )}
                      style={{ paddingLeft: 6 + depth * 12 }}
                    >
                      <span className="w-3 text-right text-[8px] tabular-nums text-muted/30">{String(i + 1).padStart(2, '0')}</span>
                      <span className="min-w-0 flex-1 truncate">{el.name}</span>
                      {track ? <span className="rounded-[2px] bg-accent/15 px-1 text-[7.5px] text-accent">{track.keyframes.length}K</span> : <span className="text-[7.5px] text-muted/30">—</span>}
                    </button>
                  );
                })}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-[9px] leading-relaxed text-muted">Apply a preset to the selected layer{selectedIds.length > 1 ? 's' : ''}. Every keyframe remains editable.</p>
                {['Reveal', 'Energy', 'Editorial', 'Data', 'Event'].map((group) => (
                  <div key={group}>
                    <p className="mb-1 text-[8.5px] uppercase tracking-[0.08em] text-muted">{group}</p>
                    <div className="space-y-1">
                      {ANIMATION_PRESETS.filter((p) => p.group === group).map((p) => (
                        <button
                          key={p.id}
                          disabled={!selectedIds.length}
                          onClick={() => { useEditor.getState().applyAnimationPreset(p.id); toast('Motion applied', p.name, 'ok'); }}
                          className="w-full rounded-[3px] border border-ink-700 bg-ink-850 p-1.5 text-left transition-colors hover:border-accent/40 hover:bg-ink-800 disabled:opacity-40"
                        >
                          <span className="flex items-center justify-between">
                            <span className="text-[9px] font-medium text-paper">{p.name}</span>
                            <span className="text-[8px] tabular-nums text-muted">{p.duration.toFixed(1)}s</span>
                          </span>
                          <span className="mt-0.5 block text-[8px] leading-snug text-muted">{p.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="border-t border-ink-700 p-2">
            <p className="mb-1 text-[8.5px] uppercase tracking-[0.08em] text-muted">Events</p>
            <div className="flex flex-wrap gap-1">
              {eventKeys.map((key) => (
                <button key={key} onClick={() => setActiveGraphic(key)} className={cn('rounded-[3px] border px-1.5 py-0.5 text-[8.5px]', graphic.key === key ? 'border-accent/40 bg-accent/10 text-paper' : 'border-ink-700 text-muted hover:text-paper')}>
                  {GRAPHIC_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-8 shrink-0 items-center gap-2 border-b border-ink-700/60 bg-ink-900/60 px-3 text-[9px] uppercase tracking-[0.08em] text-muted">
            <span className="text-paper/70">{graphic.name}</span>
            <span>/</span>
            <span>{graphic.animations.length} tracks</span>
            <span>/</span>
            <span>{graphic.fps} fps</span>
            <span className="ml-auto font-mono text-[10px] normal-case tracking-normal text-paper">{timecode(playhead, graphic.fps)}</span>
          </div>
          <div className="relative min-h-0 flex-1">
            <BroadcastBackdrop />
            <div className="absolute inset-0 p-5">
              <div className="relative h-full overflow-hidden rounded-[5px] border border-white/10">
                <FittedStage graphic={graphic} data={stageView} playing={playing} loop={false} time={playhead} onTime={setPlayhead} onComplete={() => setPlaying(false)} mode="preview" />
              </div>
            </div>
            <div className="absolute left-6 top-6 flex items-center gap-1.5">
              <Badge tone="live"><span className="h-1 w-1 rounded-full bg-live" /> Motion preview</Badge>
              <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">Plays once</Badge>
            </div>
          </div>
          <Timeline graphic={graphic} />
        </div>

        <aside className="flex w-[304px] shrink-0 flex-col border-l border-ink-700/80 bg-ink-900">
          <div className="flex h-9 items-center justify-between border-b border-ink-700/80 px-3">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Motion inspector</span>
            <Badge tone={graphic.animations.length ? 'accent' : 'neutral'}>{graphic.animations.length} tracks</Badge>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <MotionInspector graphic={graphic} />
          </div>
        </aside>
      </div>
    </div>
  );
}
