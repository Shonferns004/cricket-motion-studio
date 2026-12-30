import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowRightLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  Diamond,
  Info,
  MousePointer2,
  Pause,
  Play,
  Scissors,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AnimationTrack, Graphic, SceneElement } from '@/domain/types';
import { useEditor } from '@/store/editorStore';
import { Button, IconButton, Select, toast } from '@/components/ui';
import { cn, timecode } from '@/lib/utils';
import { graphicDuration } from '@/domain/animations';

const ROW_H = 32;
const LABEL_W = 210;
const SNAP = 20; // 1/20s

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const snapTime = (time: number) => Math.round(time * SNAP) / SNAP;

function flattenTree(el: SceneElement): SceneElement[] {
  return [el, ...(el.children ?? []).flatMap(flattenTree)];
}

function clipColor(el: SceneElement) {
  if (el.role === 'panel' || el.role === 'background') return '#5b8cff';
  if (el.role === 'accent' || el.role === 'line') return '#18b6c9';
  switch (el.type) {
    case 'text':
      return '#eaa43a';
    case 'image':
      return '#3cc98b';
    case 'group':
      return '#9b8afb';
    case 'path':
    case 'svg':
      return '#25b8a6';
    case 'mask':
      return '#e86fa8';
    default:
      return '#5b9dff';
  }
}

export function Timeline({ graphic }: { graphic: Graphic }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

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
  const timelineZoom = useEditor((s) => s.timelineZoom);
  const setTimelineZoom = useEditor((s) => s.setTimelineZoom);
  const applyAnimationPreset = useEditor((s) => s.applyAnimationPreset);
  const splitSelectedAtPlayhead = useEditor((s) => s.splitSelectedAtPlayhead);
  const trimSelectedClipLeft = useEditor((s) => s.trimSelectedClipLeft);
  const trimSelectedClipRight = useEditor((s) => s.trimSelectedClipRight);
  const deleteSelected = useEditor((s) => s.deleteSelected);

  const duration = graphicDuration(graphic);
  const width = Math.max(640, Math.round(duration * 128 * timelineZoom));
  const pxPerSecond = width / Math.max(0.01, duration);

  const rows = useMemo(() => {
    const animated = new Set(graphic.animations.map((t) => t.elementId));
    const hasActivity = (e: SceneElement): boolean =>
      showAll || animated.has(e.id) || !!e.clip || selectedIds.includes(e.id) || (e.children ?? []).some(hasActivity);
    const containsSelected = (e: SceneElement): boolean =>
      selectedIds.includes(e.id) || (e.children ?? []).some(containsSelected);
    const out: Array<{ el: SceneElement; depth: number }> = [];
    const pushSelectedChildren = (parent: SceneElement, depth: number) => {
      for (const child of parent.children ?? []) {
        if (selectedIds.includes(child.id)) out.push({ el: child, depth });
        else if (containsSelected(child)) pushSelectedChildren(child, depth + 1);
      }
    };
    for (const el of graphic.elements) {
      if (!hasActivity(el)) continue;
      out.push({ el, depth: 0 });
      // A group is always ONE row. A child row only appears when that child is selected
      // (for example from the Layers panel), so nested timing stays editable on demand.
      if (el.type === 'group' && el.children?.length) pushSelectedChildren(el, 1);
    }
    return out;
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
    e.preventDefault();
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
    e.preventDefault();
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
    e.preventDefault();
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

        <div className="ml-auto flex items-center gap-1">
          <div className="flex items-center gap-0.5">
            <IconButton label="Split at playhead" size="xs" disabled={!selectedIds.length} onClick={splitSelectedAtPlayhead}><Scissors className="h-3 w-3" /></IconButton>
            <IconButton label="Cut left of playhead" size="xs" disabled={!selectedIds.length} onClick={trimSelectedClipLeft}><ArrowLeftToLine className="h-3 w-3" /></IconButton>
            <IconButton label="Cut right of playhead" size="xs" disabled={!selectedIds.length} onClick={trimSelectedClipRight}><ArrowRightToLine className="h-3 w-3" /></IconButton>
            <IconButton label="Delete selected" size="xs" disabled={!selectedIds.length} onClick={deleteSelected}><Trash2 className="h-3 w-3" /></IconButton>
          </div>
          <Button
            size="xs"
            variant="outline"
            icon={<Diamond className="h-3 w-3" />}
            onClick={() => { addKeyframe(); toast('Keyframe added', `At ${playhead.toFixed(2)}s`); }}
            disabled={!selectedIds.length}
            title="Add a keyframe at the playhead for the selected layer"
          >
            Key
          </Button>
          <Button
            size="xs"
            variant="outline"
            icon={<ArrowRightLeft className="h-3 w-3" />}
            onClick={() => { applyInOut(); toast('In / Out applied', 'Entrance, hold, exit. Plays once.', 'ok'); }}
            title="Auto animate: add an entrance and an exit to the selected layers"
          >
            In + Out
          </Button>
          <Button size="xs" variant="ghost" onClick={() => { applyOutro(); toast('Outro added', 'Selected layers exit at the end.', 'ok'); }} title="Add an exit animation at the end">Out</Button>
          <Select
            value=""
            onChange={(e) => {
              if (e.target.value) {
                applyAnimationPreset(e.target.value);
                toast('Preset applied');
                e.target.value = '';
              }
            }}
            className="h-6 w-[112px] text-[11px]"
            disabled={!selectedIds.length}
            title="Apply an animation preset to the selected layer"
          >
            <option value="">Preset…</option>
            {['broadcast-reveal', 'cinematic-reveal', 'mask-wipe', 'scale-pop', 'rotate-3d', 'light-sweep', 'spring-rise', 'six-explosion', 'wicket-drama'].map((id) => <option key={id} value={id}>{id.replace(/-/g, ' ')}</option>)}
          </Select>
          <IconButton label="Show every layer (including layers without animation)" size="xs" active={showAll} onClick={() => setShowAll((v) => !v)}>
            <MousePointer2 className="h-3 w-3" />
          </IconButton>
          <IconButton label="How to use the timeline" size="xs" active={showHelp} onClick={() => setShowHelp((v) => !v)}>
            <CircleHelp className="h-3.5 w-3.5" />
          </IconButton>
          <div className="hidden items-center gap-1 min-[1600px]:flex">
            <IconButton label="Timeline zoom out" size="xs" onClick={() => setTimelineZoom(timelineZoom - 0.25)}><ZoomOut className="h-3 w-3" /></IconButton>
            <span className="w-8 text-center text-[11px] tabular-nums text-muted">{Math.round(timelineZoom * 100)}%</span>
            <IconButton label="Timeline zoom in" size="xs" onClick={() => setTimelineZoom(timelineZoom + 0.25)}><ZoomIn className="h-3 w-3" /></IconButton>
          </div>
          <IconButton label="Collapse timeline" size="xs" onClick={() => setExpanded(false)}><ChevronDown className="h-3 w-3" /></IconButton>
        </div>
      </div>

      {showHelp && (
        <div className="flex shrink-0 items-start gap-2 border-b border-ink-700/70 bg-ink-850 px-3 py-2 text-[11px] leading-relaxed text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-select" />
          <div className="space-y-0.5">
            <p><span className="font-semibold text-paper">How to read this timeline:</span> each row is one layer from your canvas. A group shows as a single row covering all the layers inside it.</p>
            <p><span className="font-semibold text-paper">Coloured bar</span> = the time that layer is visible on screen. Drag the bar to move it in time; drag its left/right edge to shorten or lengthen it.</p>
            <p><span className="font-semibold text-paper">◆ Diamond</span> = keyframe, a saved animation point. Double-click any empty lane to add one, then drag it to retime.</p>
            <p><span className="font-semibold text-paper">Red line</span> = playhead, the exact moment shown on the canvas. Press Space to play or pause.</p>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 select-none overflow-auto"
        onDragStart={(e) => e.preventDefault()}
      >
        <div
          style={{ width: LABEL_W + width, minHeight: '100%' }}
          className="relative"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) clearSelection();
          }}
        >
          <div className="relative">
            <div className="sticky top-0 z-30 flex h-7 border-b border-ink-700/80 bg-ink-900">
              <div className="sticky left-0 z-40 flex w-[210px] shrink-0 items-center border-r border-ink-700/80 bg-ink-900 px-2 text-[11px] uppercase tracking-[0.08em] text-muted">
                Layer timing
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
              <div className="flex h-24 items-center justify-center px-4 text-center text-[11px] text-muted">
                Nothing to time yet. Add a shape or text on the canvas, or select a layer — its timing bar will appear here.
              </div>
            )}

            {rows.map(({ el, depth }, rowIndex) => {
              const isGroupRow = el.type === 'group' && !!el.children?.length && depth === 0;
              const descendants = isGroupRow ? el.children!.flatMap(flattenTree) : [];
              const subtreeEls = isGroupRow ? [el, ...descendants] : [el];
              const timingEls = isGroupRow ? (el.clip ? subtreeEls : descendants) : [el];
              const memberTracks = subtreeEls.flatMap((m) => graphic.animations.filter((a) => a.elementId === m.id));
              const ownTrack = graphic.animations.find((a) => a.elementId === el.id);
              const tracksForMarkers = isGroupRow ? memberTracks : ownTrack ? [ownTrack] : [];
              const markers = tracksForMarkers.flatMap((track) => track.keyframes.map((k) => ({ track, k })));
              const active = selectedIds.includes(el.id);
              const color = clipColor(el);
              const clipped = timingEls.filter((m) => m.clip);
              const allClipped = timingEls.length > 0 && timingEls.every((m) => m.clip);
              const clipStart = allClipped ? Math.min(...clipped.map((m) => clamp(m.clip!.start, 0, duration))) : 0;
              const clipEnd = allClipped ? Math.max(...clipped.map((m) => clamp(m.clip!.end, 0, duration))) : duration;
              const animating = memberTracks.some((track) => track.keyframes.length >= 2);
              const hasClip = isGroupRow
                ? clipped.length > 0 || memberTracks.length > 0
                : !!el.clip || animating;
              const clipWidth = Math.max(hasClip ? 22 : 0, ((clipEnd - clipStart) / duration) * width);
              return (
              <div key={el.id} className="flex border-b border-ink-800/70" style={{ height: ROW_H }}>
                <div
                  className={cn(
                    'sticky left-0 z-20 flex w-[210px] shrink-0 items-center border-r border-ink-700/70 pr-2 text-left text-[10.5px] transition-colors',
                    active ? 'bg-select/10 text-paper' : 'bg-ink-900 text-muted hover:bg-ink-850',
                  )}
                  style={{ paddingLeft: 8 + depth * 14 }}
                >
                  <button onClick={() => select([el.id])} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                    {depth > 0 && <span className="h-2.5 w-2 shrink-0 rounded-bl-[2px] border-b border-l border-ink-600" />}
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 flex-1 truncate">{rowIndex + 1 < 10 ? '0' : ''}{rowIndex + 1} {el.name}</span>
                    {isGroupRow && (
                      <span className="shrink-0 rounded-[3px] bg-ink-800 px-1 py-px text-[9px] tabular-nums text-muted">
                        {descendants.length} layers
                      </span>
                    )}
                  </button>
                </div>

                <div
                  data-track-row
                  className={cn('relative border-l border-ink-800/60 timeline-grid', active && 'bg-select/[0.035]', rowIndex % 2 === 1 && 'bg-ink-850/20')}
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

                  {isGroupRow && !hasClip && (
                    <div className="pointer-events-none flex h-full items-center pl-3 text-[10px] italic text-muted/60">
                      Group · {descendants.length} layers — select a layer inside to time it
                    </div>
                  )}

                  {hasClip && (
                    <div
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onPointerDown={
                        isGroupRow
                          ? (e) => {
                              e.stopPropagation();
                              select([el.id]);
                            }
                          : (e) => moveClip(e, el, ownTrack, clipStart, clipEnd)
                      }
                      className={cn(
                        'group absolute top-[3px] z-10 h-[24px] select-none overflow-hidden rounded-[4px] border border-white/50 transition-shadow',
                        isGroupRow ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
                        active ? 'ring-1 ring-white/70' : '',
                      )}
                      style={{
                        left: (clipStart / duration) * width,
                        width: clipWidth,
                        background: `linear-gradient(180deg, ${color}f2 0%, ${color}c8 100%)`,
                        boxShadow: active ? `0 0 0 1px ${color}55, 0 4px 10px rgba(0,0,0,0.22)` : '0 1px 4px rgba(0,0,0,0.16)',
                      }}
                      title={
                        isGroupRow
                          ? `${el.name} · group of ${descendants.length} layers · visible ${clipStart.toFixed(2)}s to ${clipEnd.toFixed(2)}s — select a layer inside (Layers panel) to edit its own timing`
                          : `${el.name} · visible from ${clipStart.toFixed(2)}s to ${clipEnd.toFixed(2)}s`
                      }
                    >
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/20" />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-black/[0.07]" />

                      <div className="relative flex h-full items-center gap-1.5 pl-2.5 pr-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/95" />
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]">{el.name}</span>
                        {isGroupRow && clipWidth > 170 && (
                          <span className="shrink-0 rounded-[3px] bg-black/20 px-1.5 py-0.5 text-[9px] font-medium text-white/90">
                            {descendants.length} layers
                          </span>
                        )}
                        {clipWidth > (isGroupRow ? 270 : 150) && (
                          <span className="shrink-0 rounded-[3px] bg-black/20 px-1.5 py-0.5 text-[9px] font-medium tabular-nums text-white/90">
                            {clipStart.toFixed(1)}s → {clipEnd.toFixed(1)}s
                          </span>
                        )}
                      </div>

                      {/* trim edges — a group bar is a summary of its layers, so only single-layer bars trim */}
                      {!isGroupRow && (
                        <>
                          <div
                            data-clip-handle
                            onPointerDown={(e) => trimClip(e, el, ownTrack, 'left', clipStart, clipEnd)}
                            className={cn(
                              'absolute inset-y-0 left-0 w-[8px] cursor-ew-resize transition-colors hover:bg-white/25',
                              active ? 'bg-white/10' : 'bg-transparent',
                            )}
                            title="Drag to trim the start"
                          >
                            <span className="pointer-events-none absolute inset-y-[7px] left-[3px] w-[2px] rounded-full bg-white/75" />
                          </div>
                          <div
                            data-clip-handle
                            onPointerDown={(e) => trimClip(e, el, ownTrack, 'right', clipStart, clipEnd)}
                            className={cn(
                              'absolute inset-y-0 right-0 w-[8px] cursor-ew-resize transition-colors hover:bg-white/25',
                              active ? 'bg-white/10' : 'bg-transparent',
                            )}
                            title="Drag to trim the end"
                          >
                            <span className="pointer-events-none absolute inset-y-[7px] right-[3px] w-[2px] rounded-full bg-white/75" />
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Keyframes sit on the lower edge of the clip so they never cover the layer name. */}
                  {markers.map(({ track, k }) => {
                    const isSel = selectedKeyframe?.keyId === k.id;
                    const rawX = hasClip
                      ? (clipStart / duration) * width + ((k.time - clipStart) / Math.max(0.01, clipEnd - clipStart)) * clipWidth
                      : (k.time / duration) * width;
                    const x = Math.min(Math.max(rawX, 5), Math.max(5, width - 5));
                    return (
                      <button
                        key={`${track.id}:${k.id}`}
                        data-kf
                        onPointerDown={(e) => dragKey(e, track, k.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          select([track.elementId]);
                          setSelectedKeyframe({ trackId: track.id, keyId: k.id, elementId: track.elementId });
                          setPlayhead(k.time);
                        }}
                        className={cn(
                          'absolute z-20 h-[9px] w-[9px] -translate-x-1/2 rotate-45 rounded-[1px] border shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-transform hover:scale-125',
                          isSel ? 'border-white bg-accent' : 'border-white bg-[#0b1220]',
                        )}
                        style={{ left: x, top: 22.5 }}
                        title={`Keyframe at ${k.time.toFixed(2)}s · ${k.easing} — click to edit, drag to move`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

            {rows.length > 0 && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 z-10"
                style={{ left: LABEL_W + (playhead / duration) * width }}
              >
                <div className="timeline-playhead h-full" />
              </div>
            )}
          </div>

          <div
            className="sticky left-0 z-20 flex h-8 items-center gap-2 whitespace-nowrap border-t border-ink-700/60 bg-ink-900 px-2 text-[10px] text-muted"
            style={{ width: LABEL_W + width }}
            onPointerDown={() => clearSelection()}
          >
            <span className="flex items-center gap-1">
              <span className="h-2 w-4 rounded-[2px] bg-[#5b8cff]" /> Bar = layer on screen
            </span>
            <span className="text-ink-600">·</span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rotate-45 border border-[#5b6573] bg-white" /> Keyframe (animation point)
            </span>
            <span className="text-ink-600">·</span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-[2px] rounded-full bg-accent" /> Red line = playhead (current time)
            </span>
            <span className="text-ink-600">·</span>
            <span className="truncate">Drag bar to move · drag its edges to trim · double-click an empty lane to add a keyframe</span>
          </div>
        </div>
      </div>
    </div>
  );
}
