import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  Lock,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AnimationTrack, Graphic, SceneElement } from '@/domain/types';
import { useEditor } from '@/store/editorStore';
import { Button, IconButton, NumberField, Select, toast } from '@/components/ui';
import { cn, timecode } from '@/lib/utils';
import { graphicDuration } from '@/domain/animations';

const ROW_H = 38;
const LABEL_W = 220;
const SNAP = 20; // 1/20s

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const snapTime = (time: number) => Math.round(time * SNAP) / SNAP;

function clipColor(type: SceneElement['type']) {
  switch (type) {
    case 'text':
      return '#f0a33a';
    case 'image':
      return '#42d392';
    case 'group':
      return '#a78bfa';
    case 'path':
    case 'svg':
      return '#2dd4bf';
    case 'mask':
      return '#f472b6';
    default:
      return '#5b9dff';
  }
}

export function Timeline({ graphic }: { graphic: Graphic }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const playhead = useEditor((s) => s.playhead);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const playing = useEditor((s) => s.playing);
  const togglePlaying = useEditor((s) => s.togglePlaying);
  const setPlaying = useEditor((s) => s.setPlaying);
  const selectedIds = useEditor((s) => s.selectedIds);
  const selectedKeyframe = useEditor((s) => s.selectedKeyframe);
  const setSelectedKeyframe = useEditor((s) => s.setSelectedKeyframe);
  const clearSelection = useEditor((s) => s.clearSelection);
  const applyInOut = useEditor((s) => s.applyInOut);
  const applyOutro = useEditor((s) => s.applyOutro);
  const select = useEditor((s) => s.select);
  const addKeyframe = useEditor((s) => s.addKeyframe);
  const updateKeyframeLive = useEditor((s) => s.updateKeyframeLive);
  const updateElementsLive = useEditor((s) => s.updateElementsLive);
  const beginHistory = useEditor((s) => s.beginHistory);
  const setGraphicDuration = useEditor((s) => s.setGraphicDuration);
  const setFps = useEditor((s) => s.setFps);
  const timelineZoom = useEditor((s) => s.timelineZoom);
  const setTimelineZoom = useEditor((s) => s.setTimelineZoom);
  const applyAnimationPreset = useEditor((s) => s.applyAnimationPreset);
  const copyKeyframes = useEditor((s) => s.copyKeyframes);
  const pasteKeyframes = useEditor((s) => s.pasteKeyframes);
  const removeTracks = useEditor((s) => s.removeTracks);
  const toggleVisibility = useEditor((s) => s.toggleVisibility);
  const toggleLock = useEditor((s) => s.toggleLock);

  const duration = graphicDuration(graphic);
  const width = Math.max(720, Math.round(duration * 128 * timelineZoom));
  const pxPerSecond = width / Math.max(0.01, duration);

  const rows = useMemo(() => {
    if (showAll) return graphic.elements;
    const byId = new Map(graphic.elements.map((e) => [e.id, e]));
    const animated = graphic.animations.map((t) => byId.get(t.elementId)).filter(Boolean) as SceneElement[];
    const extras = graphic.elements.filter((e) => selectedIds.includes(e.id) && !animated.some((a) => a.id === e.id));
    return [...animated, ...extras];
  }, [graphic, showAll, selectedIds]);

  if (!expanded) {
    return (
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-ink-700 bg-ink-900 px-3">
        <button onClick={() => setExpanded(true)} className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted hover:text-paper">
          <ChevronDown className="h-3 w-3 rotate-180" /> Timeline collapsed · {graphic.animations.length} tracks
        </button>
        <div className="flex items-center gap-2">
          <span className="text-[11px] tabular-nums text-muted">{timecode(playhead, graphic.fps)}</span>
          <IconButton label={playing ? 'Pause' : 'Play'} size="xs" onClick={togglePlaying}>
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </IconButton>
        </div>
      </div>
    );
  }

  const timeFromClient = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(duration, ((clientX - rect.left) / rect.width) * duration));
  };

  const startScrub = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const content = e.currentTarget as HTMLElement;
    clearSelection();
    setPlaying(false);
    setPlayhead(timeFromClient(e.clientX, content));
    const move = (ev: PointerEvent) => setPlayhead(timeFromClient(ev.clientX, content));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const dragKey = (e: React.PointerEvent, track: AnimationTrack, kfId: string) => {
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    const row = target.closest('[data-track-row]') as HTMLElement;
    if (!row) return;
    select([track.elementId]);
    setSelectedKeyframe({ trackId: track.id, keyId: kfId, elementId: track.elementId });
    beginHistory();
    const move = (ev: PointerEvent) => {
      const t = snapTime(timeFromClient(ev.clientX, row));
      updateKeyframeLive(track.id, kfId, { time: t });
      setPlayhead(t);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const moveClip = (e: React.PointerEvent, el: SceneElement, track: AnimationTrack | undefined, start: number, end: number) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select([el.id]);
    beginHistory();
    const originKeys = track ? track.keyframes.map((k) => ({ id: k.id, time: k.time })) : [];
    const originClip = el.clip ? { ...el.clip } : { start: 0, end: duration };
    const span = originClip.end - originClip.start;
    let seeded = !!el.clip;
    const startX = e.clientX;
    const move = (ev: PointerEvent) => {
      const delta = (ev.clientX - startX) / pxPerSecond;
      if (Math.abs(delta) < 0.001) return;
      if (!seeded) {
        updateElementsLive([el.id], { clip: originClip });
        seeded = true;
      }
      if (track && originKeys.length >= 2) {
        originKeys.forEach((key) => {
          const time = snapTime(clamp(key.time + delta, 0, duration));
          updateKeyframeLive(track.id, key.id, { time });
        });
      }
      if (span < duration - 0.05) {
        const nextStart = snapTime(clamp(originClip.start + delta, 0, duration - span));
        updateElementsLive([el.id], { clip: { start: nextStart, end: nextStart + span } });
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const trimClip = (e: React.PointerEvent, el: SceneElement, track: AnimationTrack | undefined, edge: 'left' | 'right', start: number, end: number) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select([el.id]);
    beginHistory();
    const originKeys = track ? track.keyframes.map((k) => ({ id: k.id, time: k.time })) : [];
    const startX = e.clientX;
    const span = Math.max(0.08, end - start);
    let seeded = !!el.clip;
    const move = (ev: PointerEvent) => {
      const delta = (ev.clientX - startX) / pxPerSecond;
      let nextStart = start;
      let nextEnd = end;
      if (edge === 'left') nextStart = clamp(start + delta, 0, end - 0.08);
      else nextEnd = clamp(end + delta, start + 0.08, duration);
      if (Math.abs(nextStart - start) < 0.001 && Math.abs(nextEnd - end) < 0.001) return;
      if (!seeded) {
        updateElementsLive([el.id], { clip: { start, end } });
        seeded = true;
      }
      if (originKeys.length >= 2 && track) {
        const scale = Math.max(0.02, (nextEnd - nextStart) / span);
        originKeys.forEach((key) => {
          const time = snapTime(clamp(nextStart + (key.time - start) * scale, 0, duration));
          updateKeyframeLive(track.id, key.id, { time });
        });
      }
      updateElementsLive([el.id], { clip: { start: nextStart, end: nextEnd } });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const tickStep = timelineZoom >= 1.5 ? 0.5 : timelineZoom >= 0.8 ? 1 : timelineZoom >= 0.45 ? 2 : 5;
  const ticks = Array.from({ length: Math.floor(duration / tickStep) + 1 }, (_, i) => i * tickStep);

  return (
    <div className="flex h-[300px] shrink-0 flex-col border-t border-ink-700 bg-ink-900">
      <div className="flex h-10 items-center gap-1.5 border-b border-ink-700/80 px-2">
        <div className="flex items-center gap-0.5">
          <IconButton label="Go to start" onClick={() => setPlayhead(0)} size="xs"><ChevronsLeft className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Previous frame" onClick={() => setPlayhead(Math.max(0, playhead - 1 / graphic.fps))} size="xs"><ChevronLeft className="h-3.5 w-3.5" /></IconButton>
          <button
            onClick={togglePlaying}
            className="mx-0.5 flex h-7 w-7 items-center justify-center rounded-[4px] border border-accent/60 bg-accent text-white hover:bg-[#b7371c]"
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[1px]" />}
          </button>
          <IconButton label="Next frame" onClick={() => setPlayhead(Math.min(duration, playhead + 1 / graphic.fps))} size="xs"><ChevronRight className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Go to end" onClick={() => setPlayhead(duration)} size="xs"><ChevronsRight className="h-3.5 w-3.5" /></IconButton>
        </div>

        <div className="mx-1 h-4 w-px bg-ink-700" />
        <span className="min-w-[86px] font-mono text-[11px] tabular-nums text-paper">{timecode(playhead, graphic.fps)}</span>
        <span className="text-[11px] text-muted">/ {timecode(duration, graphic.fps)}</span>

        <div className="ml-2 flex items-center gap-1">
          <span className="hidden text-[11px] uppercase tracking-[0.08em] text-muted min-[1320px]:inline">Dur</span>
          <div className="hidden items-center gap-1 min-[1320px]:flex">
            <NumberField value={graphic.duration} onChange={setGraphicDuration} min={0.2} max={60} step={0.1} suffix="s" className="w-[62px]" />
            <span className="ml-1 text-[11px] uppercase tracking-[0.08em] text-muted">FPS</span>
            <Select value={graphic.fps} onChange={(e) => setFps(Number(e.target.value))} className="h-6 w-[62px] text-[11px]">
              {[24, 25, 30, 50, 60].map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button size="xs" variant="outline" icon={<Diamond className="h-3 w-3" />} onClick={() => { addKeyframe(); toast('Keyframe added', `At ${playhead.toFixed(2)}s`); }} disabled={!selectedIds.length}>
            Key
          </Button>
          <Button
            size="xs"
            variant="outline"
            icon={<ArrowRightLeft className="h-3 w-3" />}
            onClick={() => { applyInOut(); toast('In / Out applied', 'Entrance, hold, exit. Plays once.', 'ok'); }}
            title="Add entrance and exit keyframes to the selected layers"
          >
            In + Out
          </Button>
          <Button size="xs" variant="ghost" onClick={() => { applyOutro(); toast('Outro added', 'Selected layers exit at the end.', 'ok'); }} title="Add an exit at the end">Out</Button>
          <Select
            value=""
            onChange={(e) => {
              if (e.target.value) {
                applyAnimationPreset(e.target.value);
                toast('Preset applied');
                e.target.value = '';
              }
            }}
            className="h-6 w-[128px] text-[11px]"
            disabled={!selectedIds.length}
          >
            <option value="">Preset…</option>
            {['broadcast-reveal', 'cinematic-reveal', 'mask-wipe', 'scale-pop', 'rotate-3d', 'light-sweep', 'spring-rise', 'six-explosion', 'wicket-drama'].map((id) => <option key={id} value={id}>{id.replace(/-/g, ' ')}</option>)}
          </Select>
          <div className="hidden items-center gap-1 2xl:flex">
            <IconButton label="Copy keys" size="xs" onClick={() => selectedIds[0] && copyKeyframes(selectedIds[0])}><Copy className="h-3 w-3" /></IconButton>
            <IconButton label="Paste keys" size="xs" onClick={() => selectedIds[0] && pasteKeyframes(selectedIds[0])}><ChevronDown className="h-3 w-3" /></IconButton>
            <IconButton label="Delete keys" size="xs" onClick={() => selectedIds.forEach((id) => removeTracks([id]))}><Trash2 className="h-3 w-3" /></IconButton>
            <div className="mx-1 h-4 w-px bg-ink-700" />
          </div>
          <button onClick={() => setShowAll((v) => !v)} className={cn('hidden h-6 items-center gap-1 rounded-[3px] border px-1.5 text-[11px] uppercase tracking-[0.06em] 2xl:flex', showAll ? 'border-select/40 bg-select/10 text-select' : 'border-ink-700 text-muted hover:text-paper')}>
            <MousePointer2 className="h-3 w-3" /> All layers
          </button>
          <div className="hidden items-center gap-1 min-[1200px]:flex">
            <IconButton label="Timeline zoom out" size="xs" onClick={() => setTimelineZoom(timelineZoom - 0.25)}><ZoomOut className="h-3 w-3" /></IconButton>
            <span className="w-8 text-center text-[11px] tabular-nums text-muted">{Math.round(timelineZoom * 100)}%</span>
            <IconButton label="Timeline zoom in" size="xs" onClick={() => setTimelineZoom(timelineZoom + 0.25)}><ZoomIn className="h-3 w-3" /></IconButton>
          </div>
          <IconButton label="Collapse timeline" size="xs" onClick={() => setExpanded(false)}><ChevronDown className="h-3 w-3" /></IconButton>
        </div>
      </div>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto">
        <div
          style={{ width: LABEL_W + width, minHeight: '100%' }}
          className="relative"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) clearSelection();
          }}
        >
          <div className="sticky top-0 z-30 flex h-7 border-b border-ink-700/80 bg-ink-900">
            <div className="sticky left-0 z-40 flex w-[220px] shrink-0 items-center border-r border-ink-700/80 bg-ink-900 px-2 text-[11px] uppercase tracking-[0.08em] text-muted">
              Tracks
            </div>
            <div
              className="relative cursor-ew-resize select-none border-l border-ink-800 timeline-grid"
              style={{ width }}
              onPointerDown={startScrub}
              title="Scrub playhead"
            >
              {ticks.map((time) => {
                const x = (time / duration) * width;
                const label = Math.abs(time % 1) < 0.001 || tickStep >= 1;
                return (
                  <div key={time} className="absolute bottom-0" style={{ left: x }}>
                    <div className={cn('w-px', label ? 'h-2.5 bg-ink-500' : 'h-1.5 bg-ink-600')} />
                    {label && <span className="absolute bottom-2.5 left-1.5 text-[10px] tabular-nums text-muted">{time.toFixed(tickStep < 1 ? 1 : 0)}s</span>}
                  </div>
                );
              })}
              <div className="timeline-playhead absolute top-0 z-40 h-full" style={{ left: (playhead / duration) * width }}>
                <div className="absolute -left-[5px] -top-0 h-2.5 w-2.5 rotate-45 bg-accent" />
              </div>
            </div>
          </div>

          {rows.length === 0 && (
            <div className="flex h-24 items-center justify-center text-[11px] text-muted">
              Select a layer and add a keyframe to start a motion track.
            </div>
          )}

          {rows.map((el, rowIndex) => {
            const track = graphic.animations.find((a) => a.elementId === el.id);
            const active = selectedIds.includes(el.id);
            const color = clipColor(el.type);
            const keyTimes = track ? track.keyframes.map((k) => k.time) : [];
            const animated = keyTimes.length >= 2;
            const hasClip = !!el.clip || animated;
            const clipStart = el.clip ? clamp(el.clip.start, 0, duration) : 0;
            const clipEnd = el.clip ? clamp(el.clip.end, 0, duration) : duration;
            const clipWidth = Math.max(hasClip ? 22 : 0, ((clipEnd - clipStart) / duration) * width);
            return (
              <div key={el.id} className="flex border-b border-ink-800/70" style={{ height: ROW_H }}>
                <div
                  className={cn(
                    'sticky left-0 z-20 flex w-[220px] shrink-0 items-center gap-1 border-r border-ink-700/70 px-2 text-left text-[11px] transition-colors',
                    active ? 'bg-select/10 text-paper' : 'bg-ink-900 text-muted hover:bg-ink-850',
                  )}
                >
                  <button onClick={() => select([el.id])} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 flex-1 truncate">{rowIndex + 1 < 10 ? '0' : ''}{rowIndex + 1} {el.name}</span>
                    {track && <span className="text-[10px] tabular-nums text-muted">{track.keyframes.length}</span>}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleVisibility(el.id); }}
                    className="rounded p-0.5 text-muted hover:bg-ink-700 hover:text-paper"
                    title={el.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {el.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleLock(el.id); }}
                    className={cn('rounded p-0.5 hover:bg-ink-700', el.locked ? 'text-select' : 'text-muted hover:text-paper')}
                    title={el.locked ? 'Unlock layer' : 'Lock layer'}
                  >
                    {el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      select([el.id]);
                      addKeyframe(el.id);
                    }}
                    className="rounded p-0.5 text-muted hover:bg-ink-700 hover:text-paper"
                    title="Add keyframe at playhead"
                  >
                    <Plus className="h-2.5 w-2.5" />
                  </button>
                </div>

                <div
                  data-track-row
                  className={cn('relative border-l border-ink-800/60 timeline-grid', active && 'bg-select/[0.035]')}
                  style={{ width }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (e.target !== e.currentTarget) return;
                    select([el.id]);
                    setPlaying(false);
                    setPlayhead(timeFromClient(e.clientX, e.currentTarget));
                  }}
                  onDoubleClick={(e) => {
                    select([el.id]);
                    const time = timeFromClient(e.clientX, e.currentTarget);
                    setPlayhead(time);
                    addKeyframe(el.id);
                  }}
                >
                  {/* full-length lane */}
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] -translate-y-1/2 bg-white/[0.045]" />

                  {hasClip && (
                    <div
                      onPointerDown={(e) => moveClip(e, el, track, clipStart, clipEnd)}
                      className={cn('group absolute top-[4px] z-10 h-[30px] cursor-grab overflow-hidden rounded-[5px] border border-white/55 transition-shadow active:cursor-grabbing', active ? 'ring-1 ring-white/50' : '')}
                      style={{
                        left: (clipStart / duration) * width,
                        width: clipWidth,
                        background: `linear-gradient(180deg, ${color}d9, ${color}a8)`,
                        boxShadow: active ? `0 0 0 1px ${color}66, 0 4px 12px rgba(0,0,0,0.35)` : '0 2px 8px rgba(0,0,0,0.3)',
                      }}
                      title={`${el.name} · ${clipStart.toFixed(2)}s → ${clipEnd.toFixed(2)}s`}
                    >
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/15" />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-black/5" />

                      {/* black trim triangles, like CapCut */}
                      <div className="pointer-events-none absolute inset-y-0 left-0 w-[13px]" aria-hidden>
                        <div className="absolute inset-y-[7px] left-0 w-[7px] bg-[#0b1220]" style={{ clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }} />
                      </div>
                      <div className="pointer-events-none absolute inset-y-0 right-0 w-[13px]" aria-hidden>
                        <div className="absolute inset-y-[7px] right-0 w-[7px] bg-[#0b1220]" style={{ clipPath: 'polygon(100% 0, 0 50%, 100% 100%)' }} />
                      </div>

                      <div className="relative flex h-full items-center gap-1.5 pl-4 pr-4">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/95" />
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]">{el.name}</span>
                        <span className="shrink-0 text-[9px] font-medium tabular-nums text-white/85">{(clipEnd - clipStart).toFixed(1)}s</span>
                      </div>

                      {/* trim edges */}
                      <div
                        data-clip-handle
                        onPointerDown={(e) => trimClip(e, el, track, 'left', clipStart, clipEnd)}
                        className="absolute inset-y-0 left-0 w-[9px] cursor-ew-resize bg-white/0 hover:bg-white/25"
                        title="Trim start"
                      />
                      <div
                        data-clip-handle
                        onPointerDown={(e) => trimClip(e, el, track, 'right', clipStart, clipEnd)}
                        className="absolute inset-y-0 right-0 w-[9px] cursor-ew-resize bg-white/0 hover:bg-white/25"
                        title="Trim end"
                      />

                      {track?.keyframes.map((k) => {
                        const isSel = selectedKeyframe?.keyId === k.id;
                        return (
                          <button
                            key={k.id}
                            data-kf
                            onPointerDown={(e) => dragKey(e, track, k.id)}
                            onClick={(e) => {
                              e.stopPropagation();
                              select([el.id]);
                              setSelectedKeyframe({ trackId: track.id, keyId: k.id, elementId: el.id });
                              setPlayhead(k.time);
                            }}
                            className={cn(
                              'absolute top-1/2 z-20 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border',
                              isSel ? 'border-white bg-[#0b1220]' : 'border-white/70 bg-[#0b1220]',
                            )}
                            style={{ left: ((k.time - clipStart) / Math.max(0.01, clipEnd - clipStart)) * clipWidth }}
                            title={`${k.time.toFixed(2)}s · ${k.easing}`}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* lone keyframes for tracks without a span yet */}
                  {!hasClip && track?.keyframes.map((k) => (
                    <button
                      key={k.id}
                      data-kf
                      onPointerDown={(e) => dragKey(e, track, k.id)}
                      className="absolute top-1/2 z-20 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-white/80 bg-[#0b1220]"
                      style={{ left: (k.time / duration) * width }}
                      title={`${k.time.toFixed(2)}s`}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          <div
            className="sticky left-0 z-20 flex h-7 items-center border-t border-ink-700/60 bg-ink-900 px-2 text-[10px] uppercase tracking-[0.06em] text-muted"
            style={{ width: LABEL_W + width }}
            onPointerDown={() => clearSelection()}
          >
            <Minus className="mr-1 h-2.5 w-2.5" /> Drag clips to retime · trim edges to set when a layer appears / disappears · double-click a lane to add a key
          </div>

          <div className="pointer-events-none absolute bottom-0 top-0 z-10" style={{ left: LABEL_W + (playhead / duration) * width }}>
            <div className="timeline-playhead h-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
