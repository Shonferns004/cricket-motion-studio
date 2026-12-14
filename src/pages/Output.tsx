import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { eventPreview } from '@/domain/preview';
import type { EntityPalette, MatchEvent, MatchState, Theme } from '@/domain/types';
import { GraphicStage, BroadcastBackdrop } from '@/renderer/GraphicsRenderer';
import { joinOutput, type GraphicCommand } from '@/lib/socket';
import { onRealtime, onRealtimeState, realtime } from '@/lib/realtime';
import { graphicBehavior } from '@/domain/motion';
import { deriveTeamPalette } from '@/domain/teamTheme';
import { cn } from '@/lib/utils';

function EventFX({ graphic, palette, nonce }: { graphic: string; palette: EntityPalette; nonce: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const kind = graphic.replace('event-', '');
  const accent = kind === 'wicket' ? '#ff3b46' : kind === 'milestone' ? '#f5c451' : kind === 'six' ? palette.accent : palette.accent2;

  const particles = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        id: i,
        x: (i * 137.5) % 100,
        y: (i * 61.7) % 100,
        size: 3 + ((i * 7) % 9),
        angle: (i * 360) / 26,
        length: 120 + ((i * 53) % 260),
        delay: ((i * 31) % 40) / 100,
      })),
    [],
  );

  useEffect(() => {
    if (!nonce || !ref.current || !graphic.startsWith('event-')) return;
    const nodes = Array.from(ref.current.children) as HTMLElement[];
    nodes.forEach((node) => {
      gsap.killTweensOf(node);
      gsap.set(node, { clearProps: 'all' });
    });
    if (kind === 'four') {
      nodes.forEach((node, i) => {
        gsap.set(node, {
          left: 0,
          top: `${18 + (i * 13) % 66}%`,
          width: 180 + (i % 5) * 90,
          height: 2 + (i % 3),
          background: accent,
          opacity: 0,
        });
        gsap.fromTo(node, { x: -300, opacity: 0 }, { x: 2200, opacity: 0.85, duration: 0.65, delay: (i % 7) * 0.035, ease: 'power3.out', onComplete: () => gsap.to(node, { opacity: 0, duration: 0.35 }) });
      });
    } else if (kind === 'six') {
      nodes.forEach((node, i) => {
        const angle = (i / nodes.length) * Math.PI * 2;
        const dist = 340 + (i % 5) * 105;
        gsap.set(node, {
          left: '50%',
          top: '36%',
          width: 8 + (i % 4) * 3,
          height: 42 + (i % 5) * 18,
          background: i % 3 === 0 ? '#ffffff' : accent,
          transformOrigin: 'center bottom',
          opacity: 0,
          rotate: (angle * 180) / Math.PI,
        });
        gsap.to(node, {
          opacity: 1,
          duration: 0.08,
          delay: (i % 6) * 0.015,
          onComplete: () =>
            gsap.to(node, {
              x: Math.cos(angle) * dist,
              y: Math.sin(angle) * dist,
              rotate: (angle * 180) / Math.PI + 120,
              opacity: 0,
              duration: 0.95,
              ease: 'power3.out',
            }),
        });
      });
    } else if (kind === 'wicket') {
      nodes.forEach((node, i) => {
        gsap.set(node, {
          left: `${6 + ((i * 17) % 88)}%`,
          top: -80,
          width: 4 + (i % 4) * 3,
          height: 40 + (i % 6) * 22,
          background: i % 4 === 0 ? '#ffffff' : accent,
          opacity: 0,
          rotate: (i * 23) % 60,
        });
        gsap.to(node, {
          top: 1120,
          rotate: 140 + (i % 5) * 60,
          opacity: 0.9,
          duration: 1.1 + (i % 5) * 0.15,
          delay: (i % 8) * 0.035,
          ease: 'power2.in',
          onComplete: () => gsap.to(node, { opacity: 0, duration: 0.2 }),
        });
      });
    } else {
      nodes.forEach((node, i) => {
        gsap.set(node, {
          left: `${10 + ((i * 13) % 80)}%`,
          top: -30,
          width: 5 + (i % 4) * 2,
          height: 8 + (i % 3) * 4,
          background: i % 3 === 0 ? '#ffffff' : accent,
          opacity: 0,
        });
        gsap.to(node, {
          y: 1160,
          x: (i % 2 ? 1 : -1) * (30 + (i % 5) * 24),
          rotate: (i * 37) % 360,
          opacity: 0.85,
          duration: 1.4 + (i % 6) * 0.12,
          delay: (i % 9) * 0.04,
          ease: 'power1.in',
          onComplete: () => gsap.to(node, { opacity: 0, duration: 0.3 }),
        });
      });
    }
  }, [nonce, graphic, kind, accent]);

  if (!graphic.startsWith('event-')) return null;
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-[80] overflow-hidden">
      {particles.map((p) => (
        <span key={p.id} className="absolute block" style={{ left: 0, top: 0 }} />
      ))}
    </div>
  );
}

export function OutputPage() {
  const { themeRef, graphicKey: routeGraphic } = useParams();
  const [params] = useSearchParams();
  const { data } = useQuery({
    queryKey: ['output', themeRef ?? 'default'],
    queryFn: () => api.outputBootstrap(themeRef),
    retry: 1,
    staleTime: 10_000,
  });
  const [theme, setTheme] = useState<Theme | undefined>();
  const [match, setMatch] = useState<MatchState | undefined>();
  const [graphicKey, setGraphicKey] = useState(routeGraphic ?? params.get('graphic') ?? 'scoreboard');
  const [eventOverride, setEventOverride] = useState<MatchEvent | null>(null);
  const [onAir, setOnAir] = useState(true);
  const [playKey, setPlayKey] = useState(1);
  const [connected, setConnected] = useState(false);
  const [scale, setScale] = useState(0.5);
  const [wide, setWide] = useState(true);
  const initialKey = routeGraphic ?? params.get('graphic') ?? 'scoreboard';
  const [replayStage, setReplayStage] = useState<'idle' | 'in' | 'active' | 'out'>(
    initialKey === 'replay-in' ? 'in' : initialKey === 'replay-out' ? 'out' : initialKey === 'replay-overlay' ? 'active' : 'idle',
  );
  const restoreRef = useRef<{ key: string; onAir: boolean }>({ key: 'scoreboard', onAir: true });
  const onAirRef = useRef(onAir);
  onAirRef.current = onAir;
  const graphicRef = useRef(graphicKey);
  graphicRef.current = graphicKey;
  const scene = params.get('scene') ?? '';
  const debug = params.get('debug') === '1';
  const backdrop = params.get('backdrop') === '1';
  const still = params.get('t') != null ? Number(params.get('t')) : null;

  useLayoutEffect(() => {
    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const byWidth = w / 1920 >= h / 1080;
      setWide(byWidth);
      // In a wide/short OBS source, fill the width and anchor the graphic to the
      // bottom instead of pillarboxing the whole 16:9 canvas. This keeps lower
      // thirds spanning the source correctly.
      setScale(byWidth ? w / 1920 : h / 1080);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    document.body.classList.add('output-root');
    return () => document.body.classList.remove('output-root');
  }, []);

  useEffect(() => {
    if (!data) return;
    const found = data.theme;
    if (found) {
      setTheme(found);
      const matchId = params.get('match');
      const m = (matchId ? data.matches.find((x) => x.id === matchId) : undefined) ?? defaultMatchForTheme(found.id, data.matches);
      setMatch(m);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const emitCue = (type: string, detail: Record<string, unknown> = {}) => {
    const message = { type, ...detail };
    try {
      window.parent?.postMessage(message, '*');
    } catch {
      /* parent may be cross-origin or absent */
    }
    try {
      window.dispatchEvent(new CustomEvent('cms:broadcast', { detail: message }));
    } catch {
      /* custom events are best-effort */
    }
  };

  const safeRestoreKey = (key: string) => {
    const doc = theme?.graphics.find((entry) => entry.key === key);
    if (!doc) return 'scoreboard';
    if (key.startsWith('event-') || key.startsWith('replay')) return 'scoreboard';
    return graphicBehavior(doc) === 'persistent' ? key : 'scoreboard';
  };

  const startReplay = (event?: MatchEvent | null) => {
    if (!graphicRef.current.startsWith('replay-')) {
      restoreRef.current = { key: safeRestoreKey(graphicRef.current), onAir: onAirRef.current };
    }
    setReplayStage('in');
    setEventOverride(event ?? null);
    setGraphicKey('replay-in');
    setOnAir(true);
    setPlayKey((k) => k + 1);
    emitCue('cms:replay-in', { themeId: theme?.id });
  };

  const showReplayOverlay = (event?: MatchEvent | null) => {
    setReplayStage('active');
    if (event) setEventOverride(event);
    setGraphicKey('replay-overlay');
    setOnAir(true);
    setPlayKey((k) => k + 1);
    emitCue('cms:replay-active', { themeId: theme?.id });
  };

  const endReplay = () => {
    setReplayStage('out');
    setGraphicKey('replay-out');
    setOnAir(true);
    setPlayKey((k) => k + 1);
    emitCue('cms:replay-out', { themeId: theme?.id });
  };

  const finishReplay = () => {
    setReplayStage('idle');
    setGraphicKey(restoreRef.current.key);
    setOnAir(restoreRef.current.onAir);
    setPlayKey((k) => k + 1);
    emitCue('cms:live', { themeId: theme?.id });
  };

  useEffect(() => {
    if (!theme) return;
    const join = () => joinOutput({ themeId: theme.id, matchId: match?.id, scene: scene || undefined });
    join();
    const onCommand = (cmd: GraphicCommand) => {
      if (cmd.themeId && cmd.themeId !== theme.id) return;
      if (cmd.scene && scene && cmd.scene !== scene) return;
      if (cmd.graphic === '__hide__') {
        setOnAir(false);
        return;
      }
      if (!cmd.graphic) return;
      if (cmd.graphic === 'replay-in') {
        startReplay(cmd.event && typeof cmd.event === 'object' ? (cmd.event as MatchEvent) : null);
        return;
      }
      if (cmd.graphic === 'replay-overlay') {
        showReplayOverlay(cmd.event && typeof cmd.event === 'object' ? (cmd.event as MatchEvent) : null);
        return;
      }
      if (cmd.graphic === 'replay-out') {
        endReplay();
        return;
      }
      setReplayStage('idle');
      setGraphicKey(cmd.graphic);
      setOnAir(true);
      setPlayKey((k) => k + 1);
      setEventOverride(cmd.event && typeof cmd.event === 'object' ? (cmd.event as MatchEvent) : null);
    };
    const onMatch = (incoming: MatchState) => {
      if (incoming?.id === match?.id) setMatch(incoming);
      if (incoming?.themeId === theme.id && !match) setMatch(incoming);
    };
    const onTheme = (incoming: Theme) => {
      if (incoming?.id === theme.id) setTheme(incoming);
    };
    const offCommand = onRealtime('graphics:command', onCommand);
    const offMatch = onRealtime('match:update', onMatch);
    const offTheme = onRealtime('theme:update', onTheme);
    const offState = onRealtimeState((state) => {
      setConnected(state === 'online');
      if (state === 'online') join();
    });
    const onMessage = (e: MessageEvent) => {
      // The output echoes cut-point events to its parent. When it is the
      // top-level document, `parent === window`, so ignore its own echo.
      if (e.source === window) return;
      const body = e.data ?? {};
      if (body.type === 'cms:replay' || body.type === 'cms:replay-start' || body.type === 'cms:replay-in') {
        startReplay(body.event ?? null);
        return;
      }
      if (body.type === 'cms:replay-overlay') {
        showReplayOverlay(body.event ?? null);
        return;
      }
      if (body.type === 'cms:replay-end' || body.type === 'cms:replay-out') {
        endReplay();
        return;
      }
      if (body.type === 'cms:show' && body.graphic) {
        setReplayStage('idle');
        setGraphicKey(body.graphic);
        setOnAir(true);
        setPlayKey((k) => k + 1);
        if (body.event) setEventOverride(body.event);
      }
      if (body.type === 'cms:hide') setOnAir(false);
    };
    window.addEventListener('message', onMessage);
    return () => {
      offCommand();
      offMatch();
      offTheme();
      offState();
      window.removeEventListener('message', onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme?.id, match?.id, scene]);

  // Fire the configured video cut point while a transition is fully covering.
  useEffect(() => {
    if (!theme) return;
    if (graphicKey !== 'replay-in' && graphicKey !== 'replay-out') return;
    const transition = theme.graphics.find((g) => g.key === graphicKey);
    const switchAt = transition?.coverage?.switchAt;
    if (switchAt == null) return;
    const source = transition?.coverage?.source ?? (graphicKey === 'replay-in' ? 'replay' : 'live');
    const timer = window.setTimeout(() => {
      emitCue(source === 'replay' ? 'cms:replay-switch' : 'cms:live-switch', {
        themeId: theme.id,
        graphic: graphicKey,
        at: switchAt,
      });
    }, Math.max(0, switchAt) * 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphicKey, playKey, theme?.id]);

  const actionsRef = useRef({ startReplay, showReplayOverlay, endReplay, finishReplay });
  actionsRef.current = { startReplay, showReplayOverlay, endReplay, finishReplay };

  // A same-window control surface for OBS custom docks and local testing.
  // Cross-frame controllers should use postMessage or the realtime cue channel.
  useEffect(() => {
    const controller = {
      replay: () => actionsRef.current.startReplay(),
      overlay: () => actionsRef.current.showReplayOverlay(),
      out: () => actionsRef.current.endReplay(),
      restore: () => actionsRef.current.finishReplay(),
      show: (key: string) => {
        setReplayStage('idle');
        setGraphicKey(key);
        setOnAir(true);
        setPlayKey((k) => k + 1);
      },
      hide: () => setOnAir(false),
    };
    (window as unknown as { CMS_OUTPUT?: typeof controller }).CMS_OUTPUT = controller;
    return () => {
      delete (window as unknown as { CMS_OUTPUT?: typeof controller }).CMS_OUTPUT;
    };
  }, []);

  const graphic = theme?.graphics.find((g) => g.key === graphicKey) ?? theme?.graphics.find((g) => g.key === 'scoreboard') ?? theme?.graphics[0];

  const view = useMemo(() => {
    if (!match) return {};
    const base = buildMatchView(match);
    const fallback = graphicKey.startsWith('event-') ? eventPreview(graphicKey, base.event as MatchEvent) : null;
    const ev = eventOverride ?? fallback;
    if (ev) {
      return { ...base, event: { ...(base.event as Record<string, unknown>), ...ev, type: ev.type } };
    }
    return base;
  }, [match, eventOverride, graphicKey]);

  const livePalette = useMemo(
    () => (theme ? deriveTeamPalette(theme.palette, view) : null),
    [theme, view],
  );

  useEffect(() => {
    if (theme && graphic) document.title = `${graphic.name} — ${theme.name}`;
  }, [theme, graphic]);

  if (!theme || !graphic) {
    return <div className="fixed inset-0" style={{ background: 'transparent' }} />;
  }

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: backdrop ? '#05080b' : 'transparent' }}>
      {backdrop && <BroadcastBackdrop />}
      <div className={cn('flex h-full w-full justify-center', wide ? 'items-end' : 'items-center')}>
        <div
          className="relative"
          style={{ width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: wide ? 'center bottom' : 'center center', flexShrink: 0 }}
        >
          {onAir ? (
            <GraphicStage
              graphic={graphic}
              data={view}
              playing={still == null}
              loop={false}
              mode="output"
              time={still ?? undefined}
              playKey={playKey}
              onComplete={() => {
                if (graphic.key === 'replay-in') {
                  showReplayOverlay();
                  return;
                }
                if (graphic.key === 'replay-out') {
                  finishReplay();
                  return;
                }
                if (graphicBehavior(graphic) === 'one-shot') setOnAir(false);
              }}
              palette={theme.palette}
              className="absolute inset-0"
            />
          ) : null}
          {onAir && still == null && <EventFX graphic={graphicKey} palette={livePalette ?? theme.palette} nonce={playKey} />}
        </div>
      </div>
      {debug && (
        <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded-[3px] border border-white/15 bg-black/70 px-2 py-1 font-mono text-[10px] text-white/70">
          <span className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-ok' : 'bg-live')} />
          {theme.name} · {graphic.key} · {match?.id ?? 'no-match'} · {connected ? realtime.status.mode : 'offline'} · {scene || 'all scenes'}
          {replayStage !== 'idle' && (
            <span className="ml-1 text-accent">· replay {replayStage}</span>
          )}
          {graphic.coverage && (
            <span className="ml-1 text-white/45">· cover {graphic.coverage.start.toFixed(2)}–{graphic.coverage.end.toFixed(2)}s · cut {graphic.coverage.switchAt.toFixed(2)}s</span>
          )}
        </div>
      )}
    </div>
  );
}
