import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Layers3,
  Images,
  LogOut,
  Package,
  Plus,
  RadioTower,
  Search,
  Settings,
  Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { cn as classNames } from '@/lib/utils';
import { CommandPalette } from './CommandPalette';
import { Kbd, Menu, MenuItem, MenuSeparator, StatusDot } from './ui';
import { onRealtimeState, realtime, type RealtimeState } from '@/lib/realtime';
import { useBootstrap } from '@/hooks/useStudio';
import { initialsOf, useAuth } from '@/lib/auth';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/themes', label: 'Themes', icon: Layers },
  { to: '/match', label: 'Match', icon: RadioTower },
  { to: '/broadcast', label: 'Layers', icon: Layers3 },
  { to: '/packages', label: 'Packages', icon: Package },
  { to: '/assets', label: 'Assets', icon: Images },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const titles: Record<string, string> = {
  '': 'Dashboard',
  templates: 'Templates',
  leaderboard: 'Leaderboard',
  themes: 'My Themes',
  studio: 'Design Studio',
  animation: 'Animation Studio',
  match: 'Match Control',
  broadcast: 'Broadcast Layers',
  packages: 'Package Manager',
  assets: 'Assets Library',
  settings: 'Settings',
};

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
      <circle cx="16" cy="16" r="12.5" fill="none" stroke="#cf4324" strokeWidth="1.5" />
      <path d="M10 5.5c4 5.5 4 15.5 0 21" fill="none" stroke="#cf4324" strokeWidth="1.2" strokeDasharray="2 2.4" />
      <path d="M22 5.5c-4 5.5-4 15.5 0 21" fill="none" stroke="#141821" strokeWidth="1.2" opacity=".55" />
      <path d="M16 3.5v25" stroke="#141821" strokeWidth="1" opacity=".28" />
      <circle cx="16" cy="16" r="2.2" fill="#cf4324" />
    </svg>
  );
}

function ConnectionPill() {
  const [state, setState] = useState<RealtimeState>('connecting');
  useEffect(() => onRealtimeState((next) => setState(next)), []);
  const status = realtime.status;
  const label =
    state === 'online'
      ? status.mode === 'supabase'
        ? 'Supabase realtime live'
        : 'Output bus live'
      : state === 'connecting'
        ? 'Connecting bus'
        : 'Bus offline';
  return (
    <div
      className="hidden items-center gap-1.5 rounded-[4px] border border-ink-700 bg-ink-850 px-2 py-1 xl:flex"
      title={`${label} · ${status.detail}`}
    >
      <StatusDot tone={state === 'online' ? 'ok' : state === 'connecting' ? 'warn' : 'idle'} pulse={state === 'online'} />
      <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">{label}</span>
    </div>
  );
}

export function AppShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useBootstrap();
  const { profile, signOut } = useAuth();
  const segment = location.pathname.split('/')[1] ?? '';
  const isStudio = segment === 'studio' || segment === 'animation';
  const title = titles[segment] ?? 'Studio';
  const studioThemeId = data?.themes[0]?.id;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-ink-950 text-paper">
      {!isStudio && (
        <aside className="flex w-[76px] shrink-0 flex-col border-r border-ink-700/90 bg-ink-900">
        <NavLink to="/" className="flex h-[52px] items-center justify-center border-b border-ink-700/80" aria-label="Cricket Motion Studio home">
          <Logo />
        </NavLink>
        <nav className="flex flex-1 flex-col items-stretch gap-0.5 overflow-y-auto px-1.5 py-2">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group relative flex flex-col items-center justify-center gap-1 rounded-[5px] px-0.5 py-[7px] transition-colors duration-100',
                  isActive ? 'bg-ink-750 text-paper' : 'text-muted hover:bg-ink-850 hover:text-paper',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={cn('h-[17px] w-[17px]', isActive ? 'text-accent' : 'text-muted group-hover:text-paper')} strokeWidth={1.6} />
                  <span className={cn('text-[11px] font-medium uppercase tracking-[0.02em]', isActive ? 'text-paper' : 'text-muted')}>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-ink-700/80 p-2">
          <button
            onClick={() => navigate('/settings')}
            className="flex w-full flex-col items-center gap-1 rounded-[5px] px-1 py-1.5 text-muted transition-colors hover:bg-ink-850 hover:text-paper"
            title="Operator profile"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-ink-600 bg-ink-800 text-[12px] font-semibold tracking-wide text-paper">PR</span>
            <span className="text-[12px] uppercase tracking-[0.08em]">Producer</span>
          </button>
        </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[52px] shrink-0 items-center gap-3 border-b border-ink-700/90 bg-ink-900/95 px-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden text-[12px] font-semibold uppercase tracking-[0.16em] text-paper sm:block">Cricket Motion</span>
            <span className="hidden text-ink-500 sm:block">/</span>
            <span className="truncate text-[11.5px] text-muted">{title}</span>
          </div>

          <div className="flex-1" />
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden h-[30px] w-[240px] items-center gap-2 rounded-[5px] border border-ink-700 bg-ink-850 px-2.5 text-left text-[12px] text-muted transition-colors hover:border-ink-600 hover:text-paper md:flex lg:w-[300px]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 truncate">Search or jump to…</span>
            <Kbd>Ctrl K</Kbd>
          </button>
          <div className="flex-1" />

          <div className="flex items-center gap-2">
            {!isStudio && (
              <>
                <ConnectionPill />
                <div className="hidden h-4 w-px bg-ink-700 md:block" />
                <a
                  href={studioThemeId ? `/output/${studioThemeId}` : '/output'}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-800 px-2.5 py-[6px] text-[12px] font-medium text-paper transition-colors hover:border-ink-500 hover:bg-ink-750 md:flex"
                  title="Open browser output in a new tab"
                >
                  <Activity className="h-3.5 w-3.5 text-live" />
                  Preview output
                </a>
                <button
                  onClick={() => navigate('/themes?create=1')}
                  className="flex items-center gap-1.5 rounded-[5px] border border-accent bg-accent px-2.5 py-[6px] text-[12px] font-semibold text-white transition-colors hover:bg-[#b7371c]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New theme
                </button>
              </>
            )}
            {profile && (
              <Menu
                align="right"
                trigger={
                  <button
                    className="ml-0.5 flex h-[30px] items-center gap-1.5 rounded-[5px] border border-ink-700 bg-ink-850 pl-1 pr-2 transition-colors hover:border-ink-600"
                    title={`${profile.name} · ${profile.email}`}
                  >
                    <span
                      className="grid h-[22px] w-[22px] place-items-center rounded-full text-[8.5px] font-semibold text-white"
                      style={{ background: profile.color }}
                    >
                      {initialsOf(profile.name, profile.email)}
                    </span>
                    <span className="hidden max-w-[110px] truncate text-[11px] font-medium text-paper lg:block">{profile.name}</span>
                  </button>
                }
              >
                <div className="px-2.5 py-1.5">
                  <p className="max-w-[190px] truncate text-[11px] font-semibold text-paper">{profile.name}</p>
                  <p className="max-w-[190px] truncate text-[10px] text-muted">{profile.email}</p>
                </div>
                <MenuSeparator />
                <MenuItem icon={<LogOut className="h-3.5 w-3.5" />} onClick={() => void signOut()}>Sign out</MenuItem>
              </Menu>
            )}
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {isLoading && !data ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="w-full max-w-md">
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border border-muted/40 border-t-accent" />
                  Establishing studio bus
                </div>
                <div className="mt-3 space-y-2">
                  <div className="h-3 w-2/3 animate-pulse rounded-[2px] bg-ink-800" />
                  <div className="h-[180px] animate-pulse rounded-[8px] border border-ink-700 bg-ink-850" />
                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-[4px] border border-ink-700 bg-ink-850" />)}
                  </div>
                </div>
                <p className="mt-3 text-[12px] text-muted">Loading themes and match data.</p>
              </div>
            </div>
          ) : isError && !data ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-sm rounded-[8px] border border-ink-700 bg-ink-850 p-6 text-center">
                <Activity className="mx-auto h-6 w-6 text-accent" />
                <p className="mt-3 text-[14px] text-paper">Studio API is offline</p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">Start the API with <code className="text-select">npm run dev</code>, or check that port 8787 is reachable.</p>
                <button onClick={() => void refetch()} className="mt-4 inline-flex h-9 items-center gap-2 rounded-[6px] border border-accent bg-accent px-3.5 text-[12px] font-semibold text-white">
                  Retry connection
                </button>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex h-full min-h-[320px] items-center justify-center">
                  <span className="h-4 w-4 animate-spin rounded-full border border-muted border-t-transparent" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          )}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
