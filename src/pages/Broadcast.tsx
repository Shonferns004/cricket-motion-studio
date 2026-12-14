import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clapperboard,
  ExternalLink,
  Film,
  Layers3,
  MonitorPlay,
  Pause,
  Play,
  Radio,
  Rewind,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { BroadcastGroup, Graphic } from '@/domain/types';
import {
  BROADCAST_GROUP_LABEL,
  BROADCAST_ORDER,
  BROADCAST_STATE_LABEL,
  BROADCAST_STATES,
  BROADCAST_Z,
  OBS_SCENE_TREE,
  REPLAY_TIMING,
  VISIBILITY_MATRIX,
  declarationFor,
  groupForGraphic,
  groupSummary,
} from '@/domain/broadcast';
import { isReplayGraphic, replayStoryboard } from '@/domain/replay';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { useBootstrap } from '@/hooks/useStudio';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { Badge, Button, Select, toast } from '@/components/ui';
import { sendGraphicCommand } from '@/lib/socket';
import { cn } from '@/lib/utils';

const RULE_STYLE: Record<string, string> = {
  on: 'bg-ok/15 text-ok border-ok/30',
  off: 'bg-ink-800 text-muted border-ink-700',
  optional: 'bg-ink-800 text-muted/90 border-ink-700',
  configurable: 'bg-select/10 text-select border-select/25',
  suppressed: 'bg-live/10 text-live border-live/25',
  'until-switch': 'bg-amber-600/10 text-amber-600 border-amber-600/25',
  'after-switch': 'bg-select/10 text-select border-select/25',
  'until-covered': 'bg-accent/10 text-accent border-accent/25',
  restore: 'bg-ok/10 text-ok border-ok/25',
  override: 'bg-live/20 text-live border-live/40',
};

const RULE_LABEL: Record<string, string> = {
  on: 'On',
  off: 'Off',
  optional: 'Optional',
  configurable: 'Configurable',
  suppressed: 'Suppressed',
  'until-switch': 'Until switch',
  'after-switch': 'After switch',
  'until-covered': 'Until covered',
  restore: 'Restore',
  override: 'Override',
};

function zBadge(group: BroadcastGroup) {
  return <span className="font-mono text-[10px] tabular-nums text-muted">{BROADCAST_Z[group]}</span>;
}

export function BroadcastPage() {
  const { data } = useBootstrap();
  const [params, setParams] = useSearchParams();
  const themes = data?.themes ?? [];
  const themeId = params.get('theme') ?? '';
  const theme = themes.find((entry) => entry.id === themeId || entry.slug === themeId) ?? themes[0];
  const matches = data?.matches ?? [];

  const [selectedKey, setSelectedKey] = useState<string>('replay-in');
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [playKey, setPlayKey] = useState(1);
  const [reverse, setReverse] = useState(false);
  const reverseFrom = useRef(0);
  const reverseStart = useRef(0);

  const graphic: Graphic | undefined = useMemo(
    () => theme?.graphics.find((entry) => entry.key === selectedKey) ?? theme?.graphics.find((entry) => entry.key === 'replay-in') ?? theme?.graphics[0],
    [theme, selectedKey],
  );

  useEffect(() => {
    setTime(0);
    setReverse(false);
    setPlaying(true);
    setPlayKey((k) => k + 1);
  }, [selectedKey, theme?.id]);

  const match = useMemo(() => (theme ? defaultMatchForTheme(theme.id, matches) : undefined), [theme, matches]);
  const matchView = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const view = useMemo(() => (graphic ? designView(graphic.key, matchView as Record<string, unknown>) : {}), [graphic, matchView]);

  useEffect(() => {
    if (!reverse) return;
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - reverseStart.current) / 1000;
      const next = Math.max(0, reverseFrom.current - elapsed);
      setTime(next);
      if (next <= 0) setReverse(false);
    }, 30);
    return () => window.clearInterval(id);
  }, [reverse]);

  if (!theme || !graphic) {
    return <div className="p-6 text-[12px] text-muted">No themes yet. Create one in Themes first.</div>;
  }

  const declaration = declarationFor(graphic);
  const group = groupForGraphic(graphic);
  const duration = Math.max(0.2, graphic.duration);
  const coverage = graphic.coverage;
  const replayKey = isReplayGraphic(graphic.key) ? graphic.key : null;
  const storyboard = replayKey ? replayStoryboard(replayKey) : [];
  const timelinePct = (value: number) => `${Math.min(100, Math.max(0, (value / duration) * 100))}%`;
  const previewGraphic = graphic;

  const takeToAir = () => {
    sendGraphicCommand({ themeId: theme.id, matchId: match?.id, graphic: graphic.key, nonce: Date.now() });
    toast('Cue sent', `${graphic.name} sent to the output.`, 'ok');
  };

  return (
    <div className="mx-auto w-full max-w-[1780px] p-4 lg:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers3 className="h-3.5 w-3.5 text-select" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-select">Compositing architecture</span>
          </div>
          <h1 className="mt-1 font-cond text-[32px] font-semibold leading-none tracking-[-0.01em] text-paper">Broadcast Layers</h1>
          <p className="mt-1 max-w-[680px] text-[10.5px] leading-relaxed text-muted">
            Layer groups, suppression rules, the replay sequence contract and the OBS compositing tree. Graphics render transparent wherever video is expected.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={theme.id}
            onChange={(e) => setParams({ theme: e.target.value })}
            className="h-8 w-[190px] text-[11px]"
            aria-label="Theme"
          >
            {themes.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name}</option>
            ))}
          </Select>
          <Button size="md" variant="secondary" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => window.open(`/output/${theme.slug ?? theme.id}?graphic=${graphic.key}&debug=1`, '_blank')}>
            Open output
          </Button>
          <Button size="md" variant="primary" icon={<MonitorPlay className="h-3.5 w-3.5" />} onClick={takeToAir}>
            Take to air
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        {/* Layer hierarchy */}
        <section className="rounded-[8px] border border-ink-700 bg-ink-850">
          <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Layer hierarchy</span>
            <span className="text-[9px] text-muted">top → bottom</span>
          </div>
          <div className="divide-y divide-ink-800">
            {[...BROADCAST_ORDER].reverse().map((layerGroup) => {
              const summary = groupSummary().find((entry) => entry.group === layerGroup);
              const graphics = summary?.graphics ?? [];
              const active = groupForGraphic(graphic) === layerGroup;
              return (
                <div key={layerGroup} className={cn('px-3 py-2', active && 'bg-accent/5')}>
                  <div className="flex items-center gap-2">
                    <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-accent' : 'bg-ink-500')} />
                    <span className={cn('text-[11.5px] font-medium', active ? 'text-paper' : 'text-paper/80')}>{BROADCAST_GROUP_LABEL[layerGroup]}</span>
                    <span className="ml-auto">{zBadge(layerGroup)}</span>
                  </div>
                  {graphics.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1 pl-3.5">
                      {graphics.map((key) => (
                        <button
                          key={key}
                          onClick={() => setSelectedKey(key)}
                          className={cn(
                            'rounded-[3px] border px-1.5 py-0.5 text-[9px] transition-colors',
                            graphic.key === key ? 'border-accent/40 bg-accent/10 text-paper' : 'border-ink-700 bg-ink-800 text-muted hover:text-paper',
                          )}
                        >
                          {theme.graphics.find((entry) => entry.key === key)?.name ?? key}
                        </button>
                      ))}
                    </div>
                  )}
                  {graphics.length === 0 && (
                    <p className="mt-0.5 pl-3.5 text-[9px] text-muted/70">
                      {layerGroup === 'VIDEO' || layerGroup === 'VIDEO_EFFECTS' || layerGroup === 'BACKGROUND'
                        ? 'External video / compositor layer'
                        : 'Available to custom graphics'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="border-t border-ink-700 px-3 py-2 text-[9px] leading-relaxed text-muted">
            z-index is logical inside the renderer. OBS source order is controlled by the scene tree on the right.
          </div>
        </section>

        {/* Preview + storyboard */}
        <section className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-3 py-2">
              <Clapperboard className="h-3.5 w-3.5 text-accent" />
              <span className="text-[11px] font-medium text-paper">{graphic.name}</span>
              <Badge tone="neutral">{BROADCAST_GROUP_LABEL[group]}</Badge>
              <Badge tone={graphic.behavior === 'persistent' ? 'ok' : 'neutral'}>{graphic.behavior ?? 'one-shot'}</Badge>
              {coverage && (
                <Badge tone="gold">
                  cover {coverage.start.toFixed(2)}–{coverage.end.toFixed(2)}s · cut {coverage.switchAt.toFixed(2)}s
                </Badge>
              )}
              <div className="ml-auto flex items-center gap-1">
                <Button size="xs" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={() => { setReverse(false); setPlaying(true); setPlayKey((k) => k + 1); }}>
                  Play from start
                </Button>
                <Button size="xs" variant="ghost" icon={playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />} onClick={() => { setReverse(false); setPlaying((p) => !p); }}>
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={<Rewind className="h-3 w-3" />}
                  onClick={() => {
                    setPlaying(false);
                    reverseFrom.current = time > 0 ? time : duration;
                    reverseStart.current = performance.now();
                    setReverse(true);
                  }}
                >
                  Reverse
                </Button>
              </div>
            </div>
            <div className="relative aspect-video overflow-hidden bg-[#05080b]">
              <BroadcastBackdrop />
              <ScaledStage
                graphic={previewGraphic}
                data={view}
                playing={playing}
                loop
                mode="preview"
                playKey={playKey}
                palette={theme.palette}
                time={playing ? undefined : time}
                onTime={(next) => setTime(next)}
                className="absolute inset-0"
              />
            </div>
            <div className="border-t border-ink-700 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] tabular-nums text-muted">{time.toFixed(2)}s</span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.01}
                  value={Math.min(time, duration)}
                  onChange={(e) => { setReverse(false); setPlaying(false); setTime(Number(e.target.value)); }}
                  className="h-1 flex-1 accent-[#0a7f9e]"
                  aria-label="Animation scrubber"
                />
                <span className="font-mono text-[10px] tabular-nums text-muted">{duration.toFixed(2)}s</span>
              </div>
              <div className="relative mt-1.5 h-2 rounded-[2px] bg-ink-800">
                {coverage && (
                  <>
                    <span className="absolute inset-y-0 rounded-[2px] bg-amber-600/25" style={{ left: timelinePct(coverage.start), width: `calc(${timelinePct(coverage.end)} - ${timelinePct(coverage.start)})` }} />
                    <span className="absolute -top-0.5 h-3 w-0.5 bg-amber-600" style={{ left: timelinePct(coverage.switchAt) }} title={`Video cut ${coverage.switchAt}s`} />
                  </>
                )}
                <span className="absolute -top-0.5 h-3 w-px bg-accent" style={{ left: timelinePct(time) }} />
              </div>
              <div className="mt-1 flex justify-between text-[8.5px] uppercase tracking-[0.06em] text-muted">
                <span>0.0</span>
                {coverage && <span className="text-amber-600">coverage {coverage.start.toFixed(2)} → {coverage.end.toFixed(2)}</span>}
                {coverage && <span className="text-accent">cut {coverage.switchAt.toFixed(2)}</span>}
                <span>{duration.toFixed(1)}s</span>
              </div>
            </div>
          </div>

          {replayKey ? (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Storyboard</h2>
                </div>
                <div className="mt-2 space-y-1.5">
                  {storyboard.map((beat) => (
                    <button
                      key={`${beat.at}-${beat.label}`}
                      onClick={() => { setReverse(false); setPlaying(false); setTime(beat.at); }}
                      className="flex w-full items-start gap-2 rounded-[3px] px-1 py-0.5 text-left hover:bg-ink-800"
                    >
                      <span className="w-10 shrink-0 font-mono text-[10px] tabular-nums text-accent">{beat.at.toFixed(2)}s</span>
                      <span className="text-[10px] leading-snug text-paper/80">{beat.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
                <div className="flex items-center gap-2">
                  <Film className="h-3.5 w-3.5 text-select" />
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Sequence contract</h2>
                </div>
                <div className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-paper/80">
                  <p><span className="text-muted">IN coverage</span> {REPLAY_TIMING.coverageIn}s – {REPLAY_TIMING.revealIn}s · cut at {REPLAY_TIMING.switchToReplay}s</p>
                  <p><span className="text-muted">OUT coverage</span> {REPLAY_TIMING.coverageOut}s – {REPLAY_TIMING.revealOut}s · cut at {REPLAY_TIMING.switchToLive}s</p>
                  <p><span className="text-muted">Hold</span> {REPLAY_TIMING.holdMs}ms for a source-switch acknowledgement or timeout</p>
                  <p className="text-muted">The overlay is externally controlled; its duration is never assumed to match the replay footage.</p>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <Button size="xs" variant="outline" onClick={() => { sendGraphicCommand({ themeId: theme.id, matchId: match?.id, graphic: 'replay-in', nonce: Date.now() }); toast('Replay IN cued', 'The output controller is covering the feed.', 'ok'); }}>Cue IN</Button>
                  <Button size="xs" variant="outline" onClick={() => { sendGraphicCommand({ themeId: theme.id, matchId: match?.id, graphic: 'replay-overlay', nonce: Date.now() }); toast('Overlay cued', 'Replay label is live.', 'ok'); }}>Overlay</Button>
                  <Button size="xs" variant="outline" onClick={() => { sendGraphicCommand({ themeId: theme.id, matchId: match?.id, graphic: 'replay-out', nonce: Date.now() }); toast('Replay OUT cued', 'Returning to live.', 'ok'); }}>Cue OUT</Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-3 text-[10px] leading-relaxed text-muted">
              Select a replay transition or overlay to inspect its coverage window and storyboard. Every other graphic uses the same declaration and visibility model.
            </div>
          )}
        </section>

        {/* Rules + matrix + OBS */}
        <aside className="space-y-3">
          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 text-live" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Declaration</h2>
            </div>
            <div className="mt-2 space-y-1 text-[10px] text-paper/80">
              <div className="flex justify-between"><span className="text-muted">Group</span><span>{BROADCAST_GROUP_LABEL[declaration.group]}</span></div>
              <div className="flex justify-between"><span className="text-muted">Priority</span><span className="font-mono tabular-nums">{declaration.priority}</span></div>
              <div className="flex justify-between"><span className="text-muted">Exclusive</span><span>{declaration.exclusive ? 'Yes' : 'No'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Duration</span><span>{declaration.durationPolicy}</span></div>
              <div className="flex justify-between"><span className="text-muted">Interruptible</span><span>{declaration.interruptible ? 'Yes' : 'No'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Queue</span><span>{declaration.queue}</span></div>
              <div className="flex justify-between"><span className="text-muted">Restore previous</span><span>{declaration.restorePreviousGraphics ? 'Yes' : 'No'}</span></div>
            </div>
            {declaration.suppresses.length > 0 && (
              <div className="mt-2">
                <p className="text-[9px] uppercase tracking-[0.07em] text-muted">Suppresses</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {declaration.suppresses.map((entry) => (
                    <span key={entry} className="rounded-[2px] border border-live/25 bg-live/10 px-1 py-0.5 text-[8.5px] text-live">{BROADCAST_GROUP_LABEL[entry]}</span>
                  ))}
                </div>
              </div>
            )}
            {!declaration.exclusive && (
              <p className="mt-2 text-[9px] leading-relaxed text-muted">Coexists with compatible layers; priority still decides draw order.</p>
            )}
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Radio className="h-3.5 w-3.5 text-select" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Visibility matrix</h2>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-separate border-spacing-y-0.5 text-left">
                <thead>
                  <tr>
                    <th className="text-[8px] uppercase tracking-[0.06em] text-muted">Layer</th>
                    {BROADCAST_STATES.map((state) => (
                      <th key={state} className="px-0.5 text-center text-[7.5px] uppercase tracking-[0.04em] text-muted">
                        {BROADCAST_STATE_LABEL[state].split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {BROADCAST_ORDER.map((rowGroup) => (
                    <tr key={rowGroup}>
                      <td className="pr-1 text-[9px] text-paper/80">{BROADCAST_GROUP_LABEL[rowGroup]}</td>
                      {BROADCAST_STATES.map((state) => {
                        const rule = VISIBILITY_MATRIX[rowGroup][state];
                        return (
                          <td key={state} className="px-0.5 py-0.5 text-center">
                            <span
                              title={`${BROADCAST_GROUP_LABEL[rowGroup]} · ${BROADCAST_STATE_LABEL[state]} · ${RULE_LABEL[rule]}`}
                              className={cn('inline-block min-w-[26px] rounded-[2px] border px-1 py-0.5 text-[7.5px]', RULE_STYLE[rule] ?? 'border-ink-700 bg-ink-800 text-muted')}
                            >
                              {rule === 'suppressed' ? '—' : rule === 'off' ? '·' : rule === 'override' ? '!' : RULE_LABEL[rule]?.slice(0, 3)}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex flex-wrap gap-1 text-[8px] text-muted">
              <span className="rounded-[2px] border border-ok/30 bg-ok/10 px-1 text-ok">On</span>
              <span className="rounded-[2px] border border-live/30 bg-live/10 px-1 text-live">Suppressed</span>
              <span className="rounded-[2px] border border-amber-600/30 bg-amber-600/10 px-1 text-amber-600">Until cut</span>
              <span className="rounded-[2px] border border-select/30 bg-select/10 px-1 text-select">Configurable</span>
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <MonitorPlay className="h-3.5 w-3.5 text-accent" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">OBS scene tree</h2>
            </div>
            <div className="mt-2 space-y-0.5">
              {OBS_SCENE_TREE.map((source, index) => (
                <div key={source.label} className="flex items-start gap-1.5">
                  <span className="mt-1 font-mono text-[8px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9.5px] text-paper/85">{source.label}</p>
                    <p className="truncate text-[8px] text-muted/80">{source.note}</p>
                  </div>
                  {index < OBS_SCENE_TREE.length - 1 && <ArrowRight className="mt-1 h-2.5 w-2.5 shrink-0 rotate-90 text-ink-500" />}
                </div>
              ))}
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Prefer one transparent graphics renderer with internal groups; it keeps suppression, restoration and replay sync in a single document.</p>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Conflicts</h2>
            </div>
            <div className="mt-1.5 space-y-1 text-[9px] leading-relaxed text-muted">
              <p>Transition, full-screen and emergency graphics are exclusive. A SIX animation cannot draw over Replay IN.</p>
              <p>Score data keeps updating while the scoreboard is suppressed; restoration re-renders the latest state.</p>
              <p>Replay OUT restores only permitted live layers and never replays an outdated boundary animation.</p>
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-4 rounded-[8px] border border-ink-700 bg-ink-850 p-3">
        <div className="flex items-center gap-2">
          <Layers3 className="h-3.5 w-3.5 text-select" />
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">All graphics in this theme</h2>
          <span className="ml-auto text-[9px] text-muted">{theme.graphics.length} graphics</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {theme.graphics.map((entry) => {
            const entryGroup = groupForGraphic(entry);
            const isReplay = isReplayGraphic(entry.key);
            return (
              <button
                key={entry.key}
                onClick={() => setSelectedKey(entry.key)}
                className={cn(
                  'rounded-[3px] border px-1.5 py-1 text-left text-[9.5px] transition-colors',
                  graphic.key === entry.key ? 'border-accent/50 bg-accent/10 text-paper' : 'border-ink-700 bg-ink-800 text-muted hover:text-paper',
                )}
                title={`${entry.name} · ${entryGroup}`}
              >
                {entry.name}
                {isReplay && <span className="ml-1 text-accent">●</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
