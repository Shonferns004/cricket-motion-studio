import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDot,
  Clapperboard,
  Compass,
  Download,
  ExternalLink,
  Layers,
  Package,
  Pause,
  PenTool,
  Play,
  Plus,
  RadioTower,
  ScanLine,
  Zap,
} from 'lucide-react';
import { useBootstrap, useStats } from '@/hooks/useStudio';
import { defaultMatchForTheme, buildMatchView } from '@/domain/match';
import { ThemeCard } from '@/components/ThemeCard';
import { Badge, Button, IconButton, StatusDot, toast } from '@/components/ui';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { sendGraphicCommand } from '@/lib/socket';
import { cn, downloadBlob, formatDate, relativeTime } from '@/lib/utils';
import { buildThemePackage } from '@/lib/packageIO';

const QUICK_EVENTS = [
  { key: 'event-four', label: 'FOUR' },
  { key: 'event-six', label: 'SIX' },
  { key: 'event-wicket', label: 'WICKET' },
  { key: 'event-milestone', label: 'FIFTY' },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const { data } = useBootstrap();
  const { data: stats } = useStats();
  const themes = data?.themes ?? [];
  const [activeId, setActiveId] = useState<string>('');
  const [playing, setPlaying] = useState(true);
  const [playKey, setPlayKey] = useState(0);

  useEffect(() => {
    if (!activeId && themes.length) setActiveId(themes[0].id);
    if (activeId && !themes.some((t) => t.id === activeId) && themes.length) setActiveId(themes[0].id);
  }, [themes, activeId]);

  const activeTheme = themes.find((t) => t.id === activeId) ?? themes[0];
  const match = activeTheme ? defaultMatchForTheme(activeTheme.id, data?.matches) : data?.matches[0];
  const view = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const graphic = activeTheme?.graphics.find((g) => g.key === 'scoreboard') ?? activeTheme?.graphics[0];

  const activity = useMemo(() => {
    const items: Array<{ id: string; kind: 'export' | 'publish' | 'sale'; title: string; detail: string; at: string }> = [];
    (data?.exports ?? []).forEach((e) => items.push({ id: e.id, kind: 'export', title: `Exported ${e.themeName}`, detail: `${e.filename} · ${e.size}`, at: e.createdAt }));
    (data?.listings ?? []).forEach((l) => items.push({ id: `l-${l.id}`, kind: 'publish', title: `Published ${l.title}`, detail: `Marketplace · ${l.license}`, at: l.updatedAt }));
    (data?.purchases ?? []).forEach((p) => items.push({ id: p.id, kind: 'sale', title: `License issued`, detail: `${p.buyerName} · ${p.license}`, at: p.createdAt }));
    return items.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 5);
  }, [data]);

  const trigger = (key: string) => {
    if (!activeTheme || !match) return;
    sendGraphicCommand({ themeId: activeTheme.id, matchId: match.id, graphic: key, nonce: Date.now() });
    toast('Output instructed', `${key.replace('event-', '').toUpperCase()} sent to ${activeTheme.name} bus.`, 'ok');
  };

  const exportTheme = async () => {
    if (!activeTheme || !match) return;
    try {
      const result = await buildThemePackage(activeTheme, match);
      if (!result.validation.ok) {
        toast('Package validation failed', result.validation.errors[0]?.message ?? 'Open Package Manager for the full report.', 'error');
        return;
      }
      downloadBlob(result.blob, result.filename);
      toast('Package exported', `${result.filename} · ${(result.size / 1024 / 1024).toFixed(2)} MB`, 'ok');
    } catch (err) {
      toast('Export failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const totalGraphics = stats?.graphics ?? themes.reduce((n, t) => n + t.graphics.length, 0);
  const totalLayers = stats?.layers ?? themes.reduce((n, t) => n + t.graphics.reduce((m, g) => m + g.elements.length, 0), 0);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 lg:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(290px,0.82fr)_minmax(0,1.5fr)]">
        <div className="flex min-w-0 flex-col">
          <h1 className="max-w-[430px] font-cond text-[44px] font-semibold leading-[0.94] tracking-[-0.01em] text-paper lg:text-[52px]">
            Put a complete cricket identity on air.
          </h1>
          <p className="mt-3 max-w-[400px] text-[12px] leading-relaxed text-muted">
            Four broadcast themes, {totalGraphics} data-bound graphics and editable motion. Design it, drive it from match control, output it to OBS.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button size="md" variant="primary" icon={<PenTool className="h-4 w-4" />} onClick={() => navigate(activeTheme ? `/studio/${activeTheme.id}` : '/studio')}>
              Open design studio
            </Button>
            <Button size="md" variant="outline" icon={<ScanLine className="h-4 w-4" />} onClick={() => navigate('/generate')}>
              From image
            </Button>
            <Button size="md" variant="outline" icon={<Compass className="h-4 w-4" />} onClick={() => navigate('/discover')}>
              Discover
            </Button>
            <Button size="md" variant="outline" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/themes?create=1')}>
              New theme
            </Button>
          </div>

          <div className="mt-6 border-t border-ink-700/80 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.11em] text-muted">Signal path</span>
              <span className="flex items-center gap-1.5 text-[12px] text-muted"><StatusDot tone="ok" pulse /> online · local</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { label: 'Theme document', value: activeTheme ? `${activeTheme.name} v${activeTheme.version}` : '—', tone: 'ok' as const },
                { label: 'Data bus', value: match ? `${match.teams[0].shortName} vs ${match.teams[1].shortName} · live` : 'No match', tone: 'live' as const },
                { label: 'Output bus', value: activeTheme ? `/output/${activeTheme.slug}` : '—', tone: 'ok' as const },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-2 rounded-[4px] border border-ink-700/70 bg-ink-850/60 px-2 py-1.5">
                  <span className={cn('h-1.5 w-1.5 rounded-full', row.tone === 'live' ? 'bg-live' : 'bg-ok')} />
                  <span className="w-[112px] shrink-0 text-[12px] uppercase tracking-[0.06em] text-muted">{row.label}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-paper/80">{row.value}</span>
                  <Check className="h-3 w-3 text-ok/70" />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.11em] text-muted">Recent activity</span>
              <Link to="/packages" className="flex items-center gap-1 text-[12px] text-muted hover:text-paper">All <ArrowRight className="h-2.5 w-2.5" /></Link>
            </div>
            <div className="mt-1.5 divide-y divide-ink-800">
              {activity.map((item) => (
                <div key={item.id} className="flex items-start gap-2 py-1.5">
                  <span className={cn('mt-1.5 h-1 w-1 shrink-0 rounded-full', item.kind === 'sale' ? 'bg-ok' : item.kind === 'export' ? 'bg-accent' : 'bg-select')} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] text-paper/90">{item.title}</p>
                    <p className="truncate text-[12px] text-muted">{item.detail}</p>
                  </div>
                  <span className="shrink-0 text-[12px] text-muted">{relativeTime(item.at)}</span>
                </div>
              ))}
              {activity.length === 0 && <p className="py-2 text-[12px] text-muted">No activity yet.</p>}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="flex h-10 items-center gap-2 border-b border-ink-700/80 px-3">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.11em] text-muted">
                <CircleDot className="h-3 w-3 text-live" /> Preview monitor
              </span>
              <div className="ml-3 hidden items-center gap-1 sm:flex">
                {themes.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveId(t.id);
                      setPlayKey((k) => k + 1);
                    }}
                    className={cn(
                      'rounded-[3px] border px-1.5 py-0.5 text-[12px] transition-colors',
                      t.id === activeTheme?.id ? 'border-select/40 bg-select/10 text-select' : 'border-transparent text-muted hover:text-paper',
                    )}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <IconButton label={playing ? 'Pause preview' : 'Play preview'} size="xs" onClick={() => setPlaying((p) => !p)}>
                  {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </IconButton>
                <span className="font-mono text-[12px] text-muted">{Math.round(1 / 60 * 1000) ? '60 fps' : '60 fps'}</span>
              </div>
            </div>
            <div className="relative aspect-video overflow-hidden">
              <BroadcastBackdrop />
              {graphic && (
                <ScaledStage graphic={graphic} data={view} playing={playing} loop={false} mode="preview" playKey={playKey} onComplete={() => setPlaying(false)} palette={activeTheme?.palette} className="absolute inset-0" />
              )}
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5">
                <Badge tone="live"><span className="h-1 w-1 animate-pulse rounded-full bg-live" /> Live render</Badge>
                <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">1920 × 1080</Badge>
                <Badge tone="cyan" className="bg-black/60 text-white/90 border-white/15">Alpha</Badge>
              </div>
              <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent px-3 pb-2.5 pt-10">
                <div>
                  <p className="text-[12px] font-semibold text-white">{activeTheme?.name}</p>
                  <p className="text-[12px] uppercase tracking-[0.08em] text-white/60">{activeTheme?.tagline}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="xs" variant="ghost" className="text-white/80 hover:bg-white/10 hover:text-white" icon={<ExternalLink className="h-3 w-3" />} onClick={() => window.open(activeTheme ? `/output/${activeTheme.id}` : '/output', '_blank')}>
                    Output
                  </Button>
                  <Button size="xs" variant="secondary" icon={<PenTool className="h-3 w-3" />} onClick={() => navigate(activeTheme ? `/studio/${activeTheme.id}` : '/studio')}>
                    Edit
                  </Button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-ink-700/80 px-3 py-2">
              <span className="text-[12px] uppercase tracking-[0.08em] text-muted">Fire to output</span>
              {QUICK_EVENTS.map((e) => (
                <button key={e.key} onClick={() => trigger(e.key)} className="rounded-[3px] border border-ink-600 bg-ink-800 px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-paper/80 transition-colors hover:border-accent/40 hover:text-paper">
                  {e.label}
                </button>
              ))}
              <span className="ml-auto flex items-center gap-1 text-[12px] text-muted">
                <Zap className="h-3 w-3" /> WebSocket command
              </span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Themes', value: stats?.themes ?? themes.length, icon: Layers },
              { label: 'Graphics', value: totalGraphics, icon: Clapperboard },
              { label: 'Editable layers', value: totalLayers, icon: Package },
              { label: 'Published', value: stats?.published ?? themes.filter((t) => t.status === 'published').length, icon: RadioTower },
            ].map((s) => (
              <div key={s.label} className="rounded-[6px] border border-ink-700 bg-ink-850 px-2.5 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-[0.09em] text-muted">{s.label}</span>
                  <s.icon className="h-3 w-3 text-muted" />
                </div>
                <p className="mt-1 font-cond text-[26px] font-semibold leading-none tabular-nums text-paper">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
        <section>
          <div className="mb-2 flex items-end justify-between">
            <div>
              <h2 className="text-[15px] font-semibold text-paper">Themes in the workspace</h2>
              <p className="text-[12px] text-muted">Complete identities, each with 19 graphics and editable motion.</p>
            </div>
            <Link to="/themes" className="flex items-center gap-1 text-[12px] text-muted hover:text-paper">All themes <ArrowRight className="h-3 w-3" /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {themes.slice(0, 4).map((theme) => (
              <ThemeCard key={theme.id} theme={theme} match={defaultMatchForTheme(theme.id, data?.matches)} compact />
            ))}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-semibold text-paper">Match control</h2>
              <Link to="/match" className="flex items-center gap-1 text-[12px] text-muted hover:text-paper">Open desk <ArrowUpRight className="h-2.5 w-2.5" /></Link>
            </div>
            {match && (
              <>
                <div className="mt-2 border-y border-ink-700 py-2">
                  <div className="flex items-center justify-between text-[12px] uppercase tracking-[0.06em] text-muted">
                    <span>{match.tournament}</span>
                    <Badge tone="live">Live</Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[12px] font-semibold text-paper">{match.teams[0].shortName}</p>
                      <p className="font-cond text-[22px] font-semibold leading-none text-paper">{String((view.home as Record<string, unknown>)?.score ?? '')}</p>
                    </div>
                    <span className="text-[12px] text-muted">vs</span>
                    <div className="text-right">
                      <p className="text-[12px] font-semibold text-paper">{match.teams[1].shortName}</p>
                      <p className="font-cond text-[22px] font-semibold leading-none text-paper">{String((view.away as Record<string, unknown>)?.score ?? '')}</p>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[12px] text-accent">{String((view.match as Record<string, unknown>)?.equation ?? '')}</p>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1">
                  {QUICK_EVENTS.slice(0, 3).map((e) => (
                    <Button key={e.key} size="xs" variant="outline" onClick={() => trigger(e.key)}>{e.label}</Button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-semibold text-paper">Marketplace</h2>
              <Link to="/marketplace" className="flex items-center gap-1 text-[12px] text-muted hover:text-paper">Store <ArrowUpRight className="h-2.5 w-2.5" /></Link>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-cond text-[32px] font-semibold leading-none tabular-nums text-paper">${(stats?.sales.gross ?? 0).toLocaleString()}</span>
              <span className="text-[12px] text-muted">demo ledger</span>
            </div>
            <p className="mt-1 text-[12px] text-muted">{stats?.sales.count ?? 0} licences issued · {stats?.listings ?? 0} published listings</p>
            <div className="mt-2.5 divide-y divide-ink-800">
              {(data?.listings ?? []).slice(0, 3).map((l) => (
                <div key={l.id} className="flex items-center gap-2 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: data?.themes.find((t) => t.id === l.themeId)?.coverColor ?? '#888' }} />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-paper/80">{l.title}</span>
                  <span className="text-[12px] tabular-nums text-muted">${l.price}</span>
                  <span className="text-[12px] text-muted">★ {l.rating || 'new'}</span>
                </div>
              ))}
            </div>
            <Button size="xs" variant="ghost" className="mt-1 w-full justify-start px-0 text-muted" icon={<ArrowRight className="h-3 w-3" />} onClick={() => navigate('/marketplace')}>
              Browse marketplace
            </Button>
          </section>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)]">
        <section className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
          <div className="flex items-center justify-between border-b border-ink-700/80 px-3 py-2">
            <div>
              <h2 className="text-[12px] font-semibold text-paper">Recent exports</h2>
              <p className="text-[12px] text-muted">Packages generated from this workspace.</p>
            </div>
            <Button size="xs" variant="outline" icon={<Package className="h-3 w-3" />} onClick={() => navigate('/packages')}>Package manager</Button>
          </div>
          <div className="divide-y divide-ink-800">
            {(data?.exports ?? []).slice(0, 4).map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-3 py-2">
                <Download className="h-3.5 w-3.5 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-paper">{e.filename}</p>
                  <p className="text-[12px] text-muted">{e.themeName} · v{e.version}</p>
                </div>
                <span className="text-[12px] tabular-nums text-muted">{e.size}</span>
                <span className="w-[62px] text-right text-[12px] text-muted">{formatDate(e.createdAt)}</span>
              </div>
            ))}
            {(data?.exports ?? []).length === 0 && <p className="px-3 py-4 text-[12px] text-muted">No packages exported yet.</p>}
          </div>
        </section>
        <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-accent" />
            <h2 className="text-[12px] font-semibold text-paper">Output quick start</h2>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">Use the current theme as an OBS Browser Source. Transparent background, 1920×1080, live socket updates.</p>
          <div className="mt-2 rounded-[4px] border border-ink-700 bg-ink-900 px-2 py-1.5 font-mono text-[12px] text-select"> 
            /output/{activeTheme?.slug ?? 'theme'}?graphic=scoreboard
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Button size="xs" variant="secondary" icon={<ExternalLink className="h-3 w-3" />} onClick={() => window.open(activeTheme ? `/output/${activeTheme.id}` : '/output', '_blank')}>Open output</Button>
            <Button size="xs" variant="ghost" onClick={exportTheme} icon={<Download className="h-3 w-3" />}>Export ZIP</Button>
          </div>
        </section>
      </div>
    </div>
  );
}
