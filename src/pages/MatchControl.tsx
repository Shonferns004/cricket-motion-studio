import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Megaphone,
  Pause,
  Play,
  RadioTower,
  RotateCcw,
  Send,
  Shield,
  Siren,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import type { GraphicKey, MatchEvent, MatchState, Theme } from '@/domain/types';
import { useBootstrap } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { getSocket, joinOutput, pushMatch, sendGraphicCommand } from '@/lib/socket';
import { onRealtime } from '@/lib/realtime';
import { buildMatchView, defaultMatchForTheme, oversText } from '@/domain/match';
import { graphicBehavior } from '@/domain/motion';
import { designView, eventPreview } from '@/domain/preview';
import { BroadcastBackdrop, GraphicStage, ScaledStage } from '@/renderer/GraphicsRenderer';
import {
  Badge,
  Button,
  ColorField,
  CopyButton,
  Field,
  Input,
  Modal,
  NumberField,
  Section,
  Segmented,
  Select,
  StatusDot,
  Switch,
  toast,
} from '@/components/ui';
import { cn, relativeTime } from '@/lib/utils';

const GRAPHIC_GROUPS: Array<{ label: string; items: Array<{ key: GraphicKey; label: string }> }> = [
  {
    label: 'Match graphics',
    items: [
      { key: 'scoreboard', label: 'Scoreboard' },
      { key: 'compact-scoreboard', label: 'Compact' },
      { key: 'replay', label: 'Replay card' },
      { key: 'batting-summary', label: 'Batting' },
      { key: 'bowling-summary', label: 'Bowling' },
      { key: 'player-intro', label: 'Player intro' },
      { key: 'team-intro', label: 'Team intro' },
      { key: 'team-compare', label: 'Compare' },
      { key: 'playing-xi', label: 'Playing XI' },
      { key: 'points-table', label: 'Points table' },
      { key: 'toss', label: 'Toss' },
      { key: 'match-info', label: 'Match info' },
      { key: 'match-result', label: 'Result' },
      { key: 'innings-break', label: 'Innings break' },
      { key: 'strategic-timeout', label: 'Timeout' },
    ],
  },
  {
    label: 'Replay',
    items: [
      { key: 'replay-in', label: 'Replay IN' },
      { key: 'replay-overlay', label: 'Replay overlay' },
      { key: 'replay-out', label: 'Replay OUT' },
    ],
  },
  {
    label: 'Match events',
    items: [
      { key: 'event-four', label: 'FOUR' },
      { key: 'event-six', label: 'SIX' },
      { key: 'event-wicket', label: 'WICKET' },
      { key: 'event-milestone', label: 'Milestone' },
    ],
  },
];

interface EventCue {
  label: string;
  template: GraphicKey;
  kicker: string;
  subtitle: string;
}

const EVENT_LIBRARY: Array<{ group: string; items: EventCue[] }> = [
  {
    group: 'Boundary',
    items: [
      { label: 'FOUR', template: 'event-four', kicker: 'BOUNDARY · 4 RUNS', subtitle: 'Cracked through the gap' },
      { label: 'SIX', template: 'event-six', kicker: 'MAXIMUM · 6 RUNS', subtitle: 'Launched over long-on' },
    ],
  },
  {
    group: 'Extras',
    items: [
      { label: 'WIDE', template: 'event-four', kicker: 'EXTRA · 1 RUN', subtitle: 'Down the leg side' },
      { label: 'NO BALL', template: 'event-four', kicker: 'EXTRA · FREE HIT NEXT', subtitle: 'Overstepped' },
      { label: 'FREE HIT', template: 'event-six', kicker: 'FREE HIT · MAXIMUM', subtitle: 'No field restriction' },
    ],
  },
  {
    group: 'Wickets',
    items: [
      { label: 'WICKET', template: 'event-wicket', kicker: 'BREAKTHROUGH', subtitle: 'Timber. The crowd erupts.' },
      { label: 'RUN OUT', template: 'event-wicket', kicker: 'RUN OUT', subtitle: 'Direct hit. Short of the crease.' },
      { label: 'BOWLED', template: 'event-wicket', kicker: 'BOWLED', subtitle: 'Through the gate.' },
      { label: 'CAUGHT', template: 'event-wicket', kicker: 'CAUGHT', subtitle: 'Taken cleanly in the deep.' },
      { label: 'LBW', template: 'event-wicket', kicker: 'LBW', subtitle: 'Trapped in front. Umpire’s call.' },
      { label: 'STUMPED', template: 'event-wicket', kicker: 'STUMPED', subtitle: 'Lightning hands behind the stumps.' },
    ],
  },
  {
    group: 'Bowler',
    items: [
      { label: 'MAIDEN OVER', template: 'event-milestone', kicker: 'MAIDEN OVER', subtitle: 'Six dots. Pressure applied.' },
      { label: 'FIVE WICKET HAUL', template: 'event-milestone', kicker: 'FIVE WICKET HAUL', subtitle: 'A spell to remember.' },
      { label: 'HAT-TRICK', template: 'event-wicket', kicker: 'HAT-TRICK', subtitle: 'Three in three. Scenes.' },
    ],
  },
  {
    group: 'Batting',
    items: [
      { label: 'FIFTY', template: 'event-milestone', kicker: 'HALF CENTURY', subtitle: 'Fifty up. The innings turns.' },
      { label: 'CENTURY', template: 'event-milestone', kicker: 'CENTURY', subtitle: 'Three figures. A captain’s knock.' },
      { label: 'DOUBLE CENTURY', template: 'event-milestone', kicker: 'DOUBLE CENTURY', subtitle: 'An innings for the archives.' },
    ],
  },
  {
    group: 'Breaks',
    items: [
      { label: 'INNINGS BREAK', template: 'innings-break', kicker: 'INNINGS BREAK', subtitle: 'The chase is set.' },
      { label: 'STRATEGIC TIMEOUT', template: 'strategic-timeout', kicker: 'STRATEGIC TIMEOUT', subtitle: 'Teams return in 150 seconds.' },
      { label: 'DRINKS BREAK', template: 'strategic-timeout', kicker: 'DRINKS BREAK', subtitle: 'A short pause in play.' },
    ],
  },
  {
    group: 'Result',
    items: [
      { label: 'MATCH WON', template: 'match-result', kicker: 'MATCH RESULT', subtitle: 'The final whistle.' },
      { label: 'PLAYER OF THE MATCH', template: 'player-intro', kicker: 'PLAYER OF THE MATCH', subtitle: 'The standout performance.' },
    ],
  },
];

export function MatchControlPage() {
  const { data } = useBootstrap();
  const themes = data?.themes ?? [];
  const matches = data?.matches ?? [];
  const [themeId, setThemeId] = useState('');
  const [matchId, setMatchId] = useState('');
  const [draft, setDraft] = useState<MatchState | null>(null);
  const [activeGraphic, setActiveGraphic] = useState<GraphicKey>('scoreboard');
  const [onAir, setOnAir] = useState(true);
  const [playKey, setPlayKey] = useState(0);
  const [eventOverride, setEventOverride] = useState<MatchEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [showTeams, setShowTeams] = useState(false);
  const [eventLibraryOpen, setEventLibraryOpen] = useState(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const theme = themes.find((t) => t.id === themeId) ?? themes[0];
  const match = matches.find((m) => m.id === matchId) ?? (theme ? defaultMatchForTheme(theme.id, matches) : matches[0]);

  useEffect(() => {
    if (!themeId && themes.length) setThemeId(themes[0].id);
    if (!matchId && matches.length) setMatchId(matches[0].id);
  }, [themes, matches, themeId, matchId]);

  useEffect(() => {
    if (!theme) return;
    const related = defaultMatchForTheme(theme.id, matches);
    if (related && related.id !== matchId) setMatchId(related.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeId]);

  useEffect(() => {
    if (!match) return;
    setDraft(structuredClone(match));
    setActiveGraphic('scoreboard');
    setOnAir(true);
    setPlayKey((k) => k + 1);
    setEventOverride(null);
    joinOutput({ themeId: match.themeId, matchId: match.id, scene: 'match-control' });
    const offUpdate = onRealtime('match:update', (incoming: MatchState) => {
      if (incoming?.id === match.id) setDraft(structuredClone(incoming));
    });
    return () => {
      offUpdate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.id]);

  const view = useMemo(() => {
    if (!draft) return {};
    const base = buildMatchView(draft);
    if (eventOverride) return { ...base, event: { ...(base.event as Record<string, unknown>), ...eventOverride, type: eventOverride.type } };
    return base;
  }, [draft, eventOverride]);

  const graphic = theme?.graphics.find((g) => g.key === activeGraphic) ?? theme?.graphics[0];

  const push = (next: MatchState, immediate = false) => {
    setDraft(next);
    if (immediate) {
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushMatch(next);
      void api.saveMatch(next.id, { match: next }).catch(() => {});
      return;
    }
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      if (getSocket().connected) pushMatch(next);
      else void api.saveMatch(next.id, { match: next }).catch(() => toast('Sync failed', 'The studio API is unreachable.', 'error'));
    }, 280);
  };

  const patchInnings = (patch: Partial<MatchState['innings'][number]>) => {
    if (!draft) return;
    const next = structuredClone(draft);
    Object.assign(next.innings[next.currentInnings - 1], patch);
    next.updatedAt = new Date().toISOString();
    push(next);
  };

  const patchBatter = (which: 'striker' | 'nonStriker', patch: Record<string, unknown>) => {
    if (!draft) return;
    const next = structuredClone(draft);
    const inn = next.innings[next.currentInnings - 1];
    const batter = which === 'striker' ? inn.batters.find((b) => b.onStrike) ?? inn.batters[0] : inn.batters.find((b) => !b.onStrike) ?? inn.batters[1];
    if (!batter) return;
    Object.assign(batter, patch);
    if (typeof patch.name === 'string') {
      const player = next.players.find((p) => p.id === batter.playerId);
      if (player) player.name = patch.name;
    }
    push(next);
  };

  const patchBowler = (patch: Record<string, unknown>) => {
    if (!draft) return;
    const next = structuredClone(draft);
    const inn = next.innings[next.currentInnings - 1];
    if (!inn.bowler) return;
    Object.assign(inn.bowler, patch);
    if (typeof patch.name === 'string') {
      const player = next.players.find((p) => p.id === inn.bowler!.playerId);
      if (player) player.name = patch.name;
    }
    push(next);
  };

  const patchTeam = (side: 0 | 1, patch: Record<string, unknown>) => {
    if (!draft) return;
    const next = structuredClone(draft);
    Object.assign(next.teams[side], patch);
    push(next);
  };

  const show = (key: string, event?: MatchEvent, silent = false) => {
    if (!theme || !match) return;
    const active = draft?.innings[(draft.currentInnings ?? 1) - 1];
    const striker = active?.batters.find((b) => b.onStrike) ?? active?.batters[0];
    const strikerPlayer = draft?.players.find((p) => p.id === striker?.playerId);
    const bowlerPlayer = draft?.players.find((p) => p.id === active?.bowler?.playerId);
    const ev = event ?? (key.startsWith('event-')
      ? eventPreview(key, {
          player: key === 'event-wicket' ? bowlerPlayer?.name ?? strikerPlayer?.name : strikerPlayer?.name,
          at: new Date().toISOString(),
        })
      : undefined);
    setActiveGraphic(key as GraphicKey);
    setOnAir(key !== '__hide__');
    setEventOverride(ev ?? null);
    setPlayKey((k) => k + 1);
    sendGraphicCommand({ themeId: theme.id, matchId: match.id, graphic: key, event: ev, nonce: Date.now() });
    if (!silent) toast('Cue sent', key === '__hide__' ? 'Graphics hidden on output.' : `${key.replace('event-', '').replace(/-/g, ' ').toUpperCase()} cued to output.`, 'ok');
  };

  const hide = () => {
    if (!theme || !match) return;
    setOnAir(false);
    sendGraphicCommand({ themeId: theme.id, matchId: match.id, graphic: '__hide__', nonce: Date.now() });
    toast('Graphics hidden', 'Output is now clean.', 'ok');
  };

  const ball = async (outcome: string) => {
    if (!draft) return;
    setBusy(true);
    try {
      const result = await api.ball(draft.id, outcome);
      setDraft(result.match);
      if (result.trigger) {
        setActiveGraphic(result.trigger as GraphicKey);
        setOnAir(true);
        setEventOverride((result.event as MatchEvent) ?? null);
        setPlayKey((k) => k + 1);
      }
      toast(result.label, (result.event as MatchEvent | undefined)?.detail ?? 'Match state updated.', outcome === 'W' ? 'default' : 'ok');
    } catch (err) {
      toast('Scoring failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const milestone = (title: string) => {
    if (!draft) return;
    const batters = draft.innings[draft.currentInnings - 1]?.batters ?? [];
    const striker = batters.find((b) => b.onStrike) ?? batters[0];
    const player = draft.players.find((p) => p.id === striker?.playerId);
    const event: MatchEvent = {
      type: 'MILESTONE',
      title,
      subtitle: title === 'CENTURY' ? 'Three figures. A captain’s knock.' : 'Fifty up. The innings turns.',
      player: player?.name ?? 'Batter',
      detail: `${striker?.runs ?? 0} runs from ${striker?.balls ?? 0} balls`,
      kicker: 'MILESTONE UNLOCKED',
      at: new Date().toISOString(),
    };
    setEventOverride(event);
    show('event-milestone', event);
  };

  const cueBroadcastEvent = (cue: EventCue) => {
    if (!draft) return;
    const active = draft.innings[draft.currentInnings - 1];
    const striker = active?.batters.find((b) => b.onStrike) ?? active?.batters[0];
    const strikerPlayer = draft.players.find((p) => p.id === striker?.playerId);
    const bowlerPlayer = draft.players.find((p) => p.id === active?.bowler?.playerId);
    const playerName = cue.template === 'event-wicket' ? bowlerPlayer?.name ?? strikerPlayer?.name ?? 'Player' : strikerPlayer?.name ?? 'Player';
    const detail = `${striker?.runs ?? 0} (${striker?.balls ?? 0}) · ${active?.runs ?? 0}/${active?.wickets ?? 0} · ${oversText(active?.balls ?? 0)} ov`;
    setEventLibraryOpen(false);
    if (cue.template === 'match-result' || cue.template === 'innings-break' || cue.template === 'strategic-timeout') {
      show(cue.template);
      return;
    }
    if (cue.template === 'player-intro') {
      if (striker) {
        const next = structuredClone(draft);
        next.featuredPlayerId = striker.playerId;
        push(next, true);
      }
      show('player-intro');
      return;
    }
    const event: MatchEvent = {
      type: cue.label,
      title: cue.label,
      subtitle: cue.subtitle,
      player: playerName,
      detail,
      kicker: cue.kicker,
      at: new Date().toISOString(),
    };
    setEventOverride(event);
    show(cue.template, event);
  };

  const outputBase = theme ? `/output/${theme.slug ?? theme.id}` : '/output';

  return (
    <div className="mx-auto w-full max-w-[1700px] p-4 lg:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <StatusDot tone="live" pulse />
            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-live">Live control room</span>
          </div>
          <h1 className="mt-1 font-cond text-[32px] font-semibold leading-none tracking-[-0.01em] text-paper">Match Control</h1>
          <p className="mt-1 text-[10.5px] text-muted">Score the match, cue graphics and drive every output scene from one desk.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={theme?.id ?? ''} onChange={(e) => setThemeId(e.target.value)} className="h-8 w-[190px] text-[11px]">
            {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select value={match?.id ?? ''} onChange={(e) => setMatchId(e.target.value)} className="h-8 w-[230px] text-[11px]">
            {matches.map((m) => <option key={m.id} value={m.id}>{m.teams[0].shortName} vs {m.teams[1].shortName} · {m.tournament}</option>)}
          </Select>
          <Button size="md" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => window.open(`${outputBase}?graphic=${activeGraphic}`, '_blank')}>Open output</Button>
          <Button size="md" variant={onAir ? 'danger' : 'primary'} icon={onAir ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} onClick={() => (onAir ? hide() : show(activeGraphic))}>
            {onAir ? 'Hide graphics' : 'Back on air'}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[minmax(320px,360px)_minmax(0,1fr)_minmax(260px,300px)]">
        <div className="min-h-0 space-y-3 overflow-y-auto rounded-[8px] border border-ink-700 bg-ink-850">
          <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Match state</span>
            <span className="text-[9px] text-muted">{draft?.format}</span>
          </div>
          <div className="space-y-1 px-3 pb-3">
            <Section title="Innings" defaultOpen>
              <div className="grid grid-cols-2 gap-1.5">
                <Field label="Runs"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.runs ?? 0} min={0} onChange={(v) => patchInnings({ runs: v })} /></Field>
                <Field label="Wickets"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.wickets ?? 0} min={0} max={10} onChange={(v) => patchInnings({ wickets: v })} /></Field>
                <Field label="Overs"><Input value={oversText(draft?.innings[(draft.currentInnings ?? 1) - 1]?.balls ?? 0)} onChange={(e) => {
                  const [a, b] = e.target.value.split('.');
                  patchInnings({ balls: Math.max(0, Math.min(120, Number(a || 0) * 6 + Number(b || 0))) });
                }} className="tabular-nums" /></Field>
                <Field label="Target"><NumberField value={draft?.target ?? 0} min={0} onChange={(v) => {
                  if (!draft) return;
                  const next = structuredClone(draft);
                  next.target = v;
                  push(next);
                }} /></Field>
                <Field label="Partnership"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.partnershipRuns ?? 0} min={0} onChange={(v) => patchInnings({ partnershipRuns: v })} /></Field>
                <Field label="Partnership balls"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.partnershipBalls ?? 0} min={0} onChange={(v) => patchInnings({ partnershipBalls: v })} /></Field>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-center">
                <div className="rounded-[3px] border border-ink-700 bg-ink-900/60 py-1"><p className="text-[8px] uppercase text-muted">RR</p><p className="text-[12px] tabular-nums text-paper">{String((view.match as Record<string, unknown>)?.rr ?? '')}</p></div>
                <div className="rounded-[3px] border border-ink-700 bg-ink-900/60 py-1"><p className="text-[8px] uppercase text-muted">RRR</p><p className="text-[12px] tabular-nums text-accent">{String((view.match as Record<string, unknown>)?.rrr ?? '')}</p></div>
                <div className="rounded-[3px] border border-ink-700 bg-ink-900/60 py-1"><p className="text-[8px] uppercase text-muted">Balls left</p><p className="text-[12px] tabular-nums text-paper">{String((view.match as Record<string, unknown>)?.ballsRemaining ?? '')}</p></div>
              </div>
            </Section>

            <Section title="Striker">
              <div className="space-y-1.5">
                <Field label="Name"><Input value={draft?.players.find((p) => p.id === draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => b.onStrike)?.playerId)?.name ?? ''} onChange={(e) => patchBatter('striker', { name: e.target.value })} /></Field>
                <div className="grid grid-cols-4 gap-1">
                  <Field label="R"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => b.onStrike)?.runs ?? 0} onChange={(v) => patchBatter('striker', { runs: v })} /></Field>
                  <Field label="B"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => b.onStrike)?.balls ?? 0} onChange={(v) => patchBatter('striker', { balls: v })} /></Field>
                  <Field label="4s"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => b.onStrike)?.fours ?? 0} onChange={(v) => patchBatter('striker', { fours: v })} /></Field>
                  <Field label="6s"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => b.onStrike)?.sixes ?? 0} onChange={(v) => patchBatter('striker', { sixes: v })} /></Field>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] uppercase tracking-[0.06em] text-muted">On strike</span>
                  <button
                    onClick={() => {
                      if (!draft) return;
                      const next = structuredClone(draft);
                      next.innings[next.currentInnings - 1].batters.forEach((b) => { b.onStrike = !b.onStrike; });
                      push(next);
                    }}
                    className="text-[9px] text-select"
                  >
                    swap strike
                  </button>
                </div>
              </div>
            </Section>

            <Section title="Non-striker">
              <Field label="Name"><Input value={draft?.players.find((p) => p.id === draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => !b.onStrike)?.playerId)?.name ?? ''} onChange={(e) => patchBatter('nonStriker', { name: e.target.value })} /></Field>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                <Field label="Runs"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => !b.onStrike)?.runs ?? 0} onChange={(v) => patchBatter('nonStriker', { runs: v })} /></Field>
                <Field label="Balls"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.batters.find((b) => !b.onStrike)?.balls ?? 0} onChange={(v) => patchBatter('nonStriker', { balls: v })} /></Field>
              </div>
            </Section>

            <Section title="Bowler" defaultOpen={false}>
              <div className="space-y-1.5">
                <Field label="Name"><Input value={draft?.players.find((p) => p.id === draft?.innings[(draft.currentInnings ?? 1) - 1]?.bowler?.playerId)?.name ?? ''} onChange={(e) => patchBowler({ name: e.target.value })} /></Field>
                <div className="grid grid-cols-4 gap-1">
                  <Field label="O"><Input value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.bowler?.overs ?? '0.0'} onChange={(e) => patchBowler({ overs: e.target.value })} className="tabular-nums" /></Field>
                  <Field label="R"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.bowler?.runs ?? 0} onChange={(v) => patchBowler({ runs: v })} /></Field>
                  <Field label="W"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.bowler?.wickets ?? 0} onChange={(v) => patchBowler({ wickets: v })} /></Field>
                  <Field label="M"><NumberField value={draft?.innings[(draft.currentInnings ?? 1) - 1]?.bowler?.maidens ?? 0} onChange={(v) => patchBowler({ maidens: v })} /></Field>
                </div>
              </div>
            </Section>

            <Section title="Featured player" defaultOpen={false}>
              <div className="space-y-1.5">
                <Field label="Choose player">
                  <Select value={draft?.featuredPlayerId ?? ''} onChange={(e) => {
                    if (!draft) return;
                    const next = structuredClone(draft);
                    next.featuredPlayerId = e.target.value;
                    push(next);
                  }}>
                    {(draft?.players ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
                  </Select>
                </Field>
                <Field label="Display name"><Input value={draft?.players.find((p) => p.id === draft.featuredPlayerId)?.name ?? ''} onChange={(e) => {
                  if (!draft) return;
                  const next = structuredClone(draft);
                  const p = next.players.find((x) => x.id === next.featuredPlayerId);
                  if (p) p.name = e.target.value;
                  push(next);
                }} /></Field>
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label="Role">
                    <Select value={draft?.players.find((p) => p.id === draft.featuredPlayerId)?.role ?? 'Batter'} onChange={(e) => {
                      if (!draft) return;
                      const next = structuredClone(draft);
                      const p = next.players.find((x) => x.id === next.featuredPlayerId);
                      if (p) p.role = e.target.value as typeof p.role;
                      push(next);
                    }}>
                      {['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper'].map((r) => <option key={r}>{r}</option>)}
                    </Select>
                  </Field>
                  <Field label="Jersey">
                    <NumberField value={draft?.players.find((p) => p.id === draft.featuredPlayerId)?.jersey ?? 0} min={0} max={99} onChange={(v) => {
                      if (!draft) return;
                      const next = structuredClone(draft);
                      const p = next.players.find((x) => x.id === next.featuredPlayerId);
                      if (p) p.jersey = v;
                      push(next);
                    }} />
                  </Field>
                </div>
              </div>
            </Section>

            <Section title="Team identity" defaultOpen={false}>
              <button onClick={() => setShowTeams((v) => !v)} className="mb-1 flex w-full items-center justify-between text-[9.5px] text-muted hover:text-paper">
                {showTeams ? 'Hide team fields' : 'Edit team names and colours'}
                <ChevronDown className={cn('h-3 w-3 transition-transform', showTeams && 'rotate-180')} />
              </button>
              {showTeams && draft && (
                <div className="space-y-2">
                  {([0, 1] as const).map((side) => (
                    <div key={side} className="space-y-1 rounded-[3px] border border-ink-700 bg-ink-900/40 p-1.5">
                      <div className="grid grid-cols-2 gap-1">
                        <Field label={side === 0 ? 'Home name' : 'Away name'}><Input value={draft.teams[side].name} onChange={(e) => patchTeam(side, { name: e.target.value })} /></Field>
                        <Field label="Short"><Input value={draft.teams[side].shortName} onChange={(e) => patchTeam(side, { shortName: e.target.value.toUpperCase() })} /></Field>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <Field label="Primary"><ColorField value={draft.teams[side].color} onChange={(color) => patchTeam(side, { color })} /></Field>
                        <Field label="Secondary"><ColorField value={draft.teams[side].color2} onChange={(color) => patchTeam(side, { color2: color })} /></Field>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Broadcast" defaultOpen={false}>
              <div className="grid grid-cols-2 gap-1.5">
                <Field label="Venue"><Input value={draft?.venue ?? ''} onChange={(e) => draft && push({ ...draft, venue: e.target.value })} /></Field>
                <Field label="Tournament"><Input value={draft?.tournament ?? ''} onChange={(e) => draft && push({ ...draft, tournament: e.target.value })} /></Field>
                <Field label="Status text" className="col-span-2"><Input value={draft?.statusText ?? ''} onChange={(e) => draft && push({ ...draft, statusText: e.target.value })} /></Field>
                <Field label="Powerplay"><Input value={draft?.powerplay ?? ''} onChange={(e) => draft && push({ ...draft, powerplay: e.target.value })} /></Field>
                <Field label="Winner">
                  <Select value={draft?.winnerId ?? ''} onChange={(e) => draft && push({ ...draft, winnerId: e.target.value || undefined })}>
                    <option value="">No result declared</option>
                    {draft?.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </Field>
                <Field label="Result line" className="col-span-2"><Input value={draft?.result ?? ''} placeholder="e.g. Nova Strikers won by 6 wickets" onChange={(e) => draft && push({ ...draft, result: e.target.value })} /></Field>
              </div>
            </Section>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="flex h-9 items-center gap-2 border-b border-ink-700 px-3">
              <span className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted"><RadioTower className="h-3 w-3 text-live" /> Program monitor</span>
              <Badge tone={onAir ? 'live' : 'neutral'}>{onAir ? 'On air' : 'Clean feed'}</Badge>
              <span className="text-[9px] text-muted">{graphic?.name}</span>
              {graphic && (
                <span className="rounded-[3px] border border-ink-700 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-muted">
                  {graphicBehavior(graphic) === 'one-shot' ? `One-time · ${graphic.duration.toFixed(1)}s` : 'Constant'}
                </span>
              )}
              <span className="rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-accent">
                Team colour
              </span>
              <div className="ml-auto flex items-center gap-1">
                <Button size="xs" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={() => show(activeGraphic)}>Replay</Button>
                <Button size="xs" variant="ghost" icon={onAir ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />} onClick={() => (onAir ? hide() : show(activeGraphic))}>{onAir ? 'Hide' : 'Show'}</Button>
              </div>
            </div>
            <div className="relative aspect-video overflow-hidden">
              <BroadcastBackdrop />
              {onAir && graphic ? (
                <ScaledStage
                  graphic={graphic}
                  data={view}
                  playing
                  loop={false}
                  mode="preview"
                  playKey={playKey}
                  palette={theme?.palette}
                  className="absolute inset-0"
                  onComplete={() => {
                    if (graphicBehavior(graphic) === 'one-shot') setOnAir(false);
                  }}
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <div className="h-10 w-10 rounded-full border border-white/15" />
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/40">Clean feed · graphics hidden</p>
                </div>
              )}
              <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5">
                <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">1920 × 1080</Badge>
                <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">Alpha</Badge>
              </div>
            </div>
            <div className="border-t border-ink-700 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Ball</span>
                {['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB'].map((o) => (
                  <button
                    key={o}
                    onClick={() => void ball(o)}
                    disabled={busy}
                    className={cn(
                      'h-8 min-w-8 rounded-[4px] border px-2 text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-40',
                      o === '4' || o === '6' ? 'border-accent/50 bg-accent/10 text-[#a8361f] hover:bg-accent/20' : o === 'W' ? 'border-live/50 bg-live/10 text-[#a41e32] hover:bg-live/20' : 'border-ink-600 bg-ink-800 text-paper hover:border-ink-500',
                    )}
                  >
                    {o}
                  </button>
                ))}
                <span className="ml-auto text-[8.5px] text-muted">Scoring pushes state & fires the matching event animation</span>
              </div>
            </div>
          </div>

          <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Cue graphics</span>
              <div className="flex items-center gap-1">
                <span className="text-[8.5px] text-muted">Click to take to air</span>
              </div>
            </div>
            {GRAPHIC_GROUPS.map((group) => (
              <div key={group.label} className="mt-2">
                <p className="mb-1 text-[8.5px] uppercase tracking-[0.08em] text-muted">{group.label}</p>
                <div className="flex flex-wrap gap-1">
                  {group.items.map((item) => (
                    <button
                      key={item.key}
                      onClick={() => show(item.key)}
                      className={cn(
                        'rounded-[3px] border px-2 py-1 text-[9.5px] transition-colors',
                        activeGraphic === item.key && onAir ? 'border-accent/50 bg-accent/10 text-paper' : 'border-ink-700 bg-ink-800 text-muted hover:border-ink-600 hover:text-paper',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-ink-700 pt-2">
              <span className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Milestones</span>
              <Button size="xs" variant="outline" onClick={() => milestone('FIFTY')}>FIFTY</Button>
              <Button size="xs" variant="outline" onClick={() => milestone('CENTURY')}>CENTURY</Button>
              <Button size="xs" variant="outline" onClick={() => milestone('DOUBLE CENTURY')}>DOUBLE</Button>
              <Button size="xs" variant="outline" onClick={() => setEventLibraryOpen(true)} icon={<Zap className="h-3 w-3" />}>All 22 events</Button>
              <Button size="xs" variant="outline" onClick={() => {
                const active = draft?.innings[(draft.currentInnings ?? 1) - 1];
                const bowler = draft?.players.find((p) => p.id === active?.bowler?.playerId);
                const e: MatchEvent = { type: 'HAT-TRICK', title: 'HAT-TRICK', subtitle: 'Three in three. Scenes.', player: bowler?.name ?? 'Bowler', detail: 'Three wickets in three balls', at: new Date().toISOString() };
                setEventOverride(e);
                show('event-wicket', e);
              }}>HAT-TRICK</Button>
            </div>
          </div>

          <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Replay sequence</span>
              <Badge tone={activeGraphic.startsWith('replay-') && onAir ? 'live' : 'neutral'}>
                {activeGraphic === 'replay-in' ? 'Covering' : activeGraphic === 'replay-overlay' && onAir ? 'Replay active' : activeGraphic === 'replay-out' ? 'Returning' : 'Standby'}
              </Badge>
            </div>
            <p className="mt-1 text-[9px] leading-relaxed text-muted">
              IN covers the feed, cuts to replay at 1.40s, shows the transparent overlay, then OUT cuts back to live at 0.80s.
              The output controller advances the sequence and emits the cut-point events.
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1">
              <Button size="xs" variant="outline" onClick={() => show('replay-in')}>Replay IN</Button>
              <Button size="xs" variant="outline" onClick={() => show('replay-overlay')}>Overlay</Button>
              <Button size="xs" variant="outline" onClick={() => show('replay-out')}>Return live</Button>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-[3px] border border-ink-700 bg-ink-900/50 px-2 py-1 text-[8.5px] text-muted">
              <span>Coverage IN 0.95–2.45s · cut 1.40s</span>
              <span>OUT 0.30–1.55s · cut 0.80s</span>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-[3px] border border-ink-700 bg-ink-900 p-2 text-[8px] leading-relaxed text-select/90">{`parent.postMessage({ type: 'cms:replay' }, '*')
parent.postMessage({ type: 'cms:replay-end' }, '*')`}</pre>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-2 xl:col-span-1">
          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Output scenes</h2>
              <Badge tone="ok">OBS ready</Badge>
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { label: 'Main graphics', url: `${outputBase}?graphic=scoreboard` },
                { label: 'Event layer', url: `${outputBase}?graphic=event-six` },
                { label: 'Replay IN / OUT', url: `${outputBase}?graphic=replay-in` },
                { label: 'Replay overlay', url: `${outputBase}?graphic=replay-overlay` },
                { label: 'Clean feed', url: outputBase },
              ].map((scene) => (
                <div key={scene.label} className="rounded-[3px] border border-ink-700 bg-ink-900/50 p-1.5">
                  <p className="text-[9px] text-paper">{scene.label}</p>
                  <p className="mt-0.5 truncate font-mono text-[8px] text-muted">{scene.url}</p>
                  <div className="mt-1 flex items-center gap-1">
                    <CopyButton value={`${window.location.origin}${scene.url}`} label="Copy URL" />
                    <a href={scene.url} target="_blank" rel="noreferrer" className="flex items-center gap-0.5 rounded-[3px] border border-ink-600 px-1.5 py-0.5 text-[8px] text-muted hover:text-paper"><ExternalLink className="h-2.5 w-2.5" /> open</a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Event log</h2>
              <span className="text-[8.5px] text-muted">auto</span>
            </div>
            <div className="mt-1.5 max-h-[220px] space-y-1 overflow-y-auto">
              {(draft?.recentEvents ?? []).map((e, i) => (
                <div key={`${e.at}-${i}`} className="flex items-start gap-1.5 border-b border-ink-800 py-1 last:border-0">
                  <span className={cn('mt-1 h-1 w-1 shrink-0 rounded-full', e.type === 'WICKET' ? 'bg-live' : e.type === 'SIX' ? 'bg-accent' : e.type === 'FOUR' ? 'bg-select' : 'bg-muted')} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9.5px] text-paper/90">{e.title} · {e.player}</p>
                    <p className="truncate text-[8.5px] text-muted">{e.detail}</p>
                  </div>
                  <span className="shrink-0 text-[8px] text-muted">{relativeTime(e.at)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Zap className="h-3 w-3 text-accent" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">External score adapter</h2>
            </div>
            <p className="mt-1 text-[9px] leading-relaxed text-muted">Push a full match state or cue a graphic from any scoring system over HTTP or Socket.IO.</p>
            <pre className="mt-1.5 overflow-x-auto rounded-[3px] border border-ink-700 bg-ink-900 p-2 text-[8px] leading-relaxed text-select/90">{`POST /api/live/${draft?.id ?? ':matchId'}
{ "match": { ...match state },
  "graphic": "event-six" }`}</pre>
            <CopyButton value={`curl -X POST ${window.location.origin}/api/live/${draft?.id ?? ':matchId'} -H "Content-Type: application/json" -d '{"graphic":"event-six"}'`} label="Copy curl" className="mt-1" />
          </section>
        </div>
      </div>

      <Modal
        open={eventLibraryOpen}
        onClose={() => setEventLibraryOpen(false)}
        title="Broadcast event library"
        description="22 event cues. Each takes its own title, kicker, player line and motion path to the output."
        width="max-w-[760px]"
        footer={<Button variant="ghost" onClick={() => setEventLibraryOpen(false)}>Close</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {EVENT_LIBRARY.map((group) => (
            <div key={group.group}>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">{group.group}</p>
              <div className="flex flex-wrap gap-1">
                {group.items.map((item) => (
                  <button
                    key={item.label}
                    onClick={() => cueBroadcastEvent(item)}
                    className="rounded-[3px] border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-paper/85 transition-colors hover:border-accent/40 hover:text-paper"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
