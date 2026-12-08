import { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clapperboard,
  Command,
  CornerDownLeft,
  LayoutDashboard,
  Layers,
  Package,
  PenTool,
  Plus,
  RadioTower,
  ScanLine,
  Search,
  Settings,
  Store,
  Images,
  Trophy,
  Compass,
} from 'lucide-react';
import { useBootstrap, lastThemeId } from '@/hooks/useStudio';
import { cn } from '@/lib/utils';
import { Kbd } from '@/components/ui';

const pages = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Leaderboards', path: '/leaderboard', icon: Trophy },
  { label: 'Discover templates', path: '/discover', icon: Compass },
  { label: 'My Themes', path: '/themes', icon: Layers },
  { label: 'Theme Marketplace', path: '/marketplace', icon: Store },
  { label: 'Design Studio', path: '/studio', icon: PenTool },
  { label: 'Image to Theme Generator', path: '/generate', icon: ScanLine },
  { label: 'Animation Studio', path: '/animation', icon: Clapperboard },
  { label: 'Match Control', path: '/match', icon: RadioTower },
  { label: 'Package Manager', path: '/packages', icon: Package },
  { label: 'Assets Library', path: '/assets', icon: Images },
  { label: 'Settings', path: '/settings', icon: Settings },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { data } = useBootstrap();

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = pages.map((p) => ({ id: p.path, label: p.label, kind: 'Navigate', path: p.path, icon: p.icon }));
    const theme = lastThemeId() ?? data?.themes[0]?.id;
    const actions = [
      { id: 'new-theme', label: 'Create a new theme', kind: 'Action', path: '/themes?create=1', icon: Plus },
      { id: 'discover-templates', label: 'Discover BCCI-inspired collections and templates', kind: 'Action', path: '/discover', icon: Compass },
      { id: 'generate-theme', label: 'Generate a theme from reference images', kind: 'Action', path: '/generate', icon: ScanLine },
      { id: 'open-studio', label: 'Open Design Studio', kind: 'Action', path: theme ? `/studio/${theme}` : '/studio', icon: PenTool },
      { id: 'open-output', label: 'Open live output', kind: 'Action', path: theme ? `/output/${theme}` : '/output', icon: RadioTower },
      { id: 'packages', label: 'Export a package', kind: 'Action', path: '/packages', icon: Package },
    ];
    const themes = (data?.themes ?? []).map((t) => ({
      id: `theme-${t.id}`,
      label: t.name,
      kind: 'Theme',
      path: `/studio/${t.id}`,
      icon: Layers,
      meta: `${t.graphics.length} graphics · v${t.version}`,
    }));
    const all = [...actions, ...base, ...themes];
    if (!q) return all.slice(0, 14);
    return all.filter((i) => `${i.label} ${i.kind}`.toLowerCase().includes(q)).slice(0, 14);
  }, [query, data]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  if (!open) return null;

  const run = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-[8px] border border-ink-600 bg-ink-850 shadow-[0_30px_90px_rgba(20,24,33,0.22)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-ink-700 px-3">
          <Search className="h-4 w-4 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(items.length - 1, i + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              }
              if (e.key === 'Enter' && items[index]) run(items[index].path);
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Search pages, themes and actions…"
            className="h-11 flex-1 bg-transparent text-[13px] text-paper outline-none placeholder:text-muted"
          />
          <Kbd>ESC</Kbd>
        </div>
        <div className="max-h-[380px] overflow-y-auto py-1.5">
          {items.length === 0 && <p className="px-3 py-8 text-center text-[12px] text-muted">No matches. Try “scoreboard” or a theme name.</p>}
          {items.map((item, i) => (
            <button
              key={item.id}
              onMouseEnter={() => setIndex(i)}
              onClick={() => run(item.path)}
              className={cn(
                'flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors',
                i === index ? 'bg-ink-750' : 'hover:bg-ink-800',
              )}
            >
              <item.icon className={cn('h-3.5 w-3.5', i === index ? 'text-select' : 'text-muted')} />
              <span className="flex-1 truncate text-[12px] text-paper">{item.label}</span>
              {'meta' in item && item.meta ? <span className="text-[10px] text-muted">{String(item.meta)}</span> : null}
              <span className="w-[70px] text-right text-[9px] uppercase tracking-[0.08em] text-muted">{item.kind}</span>
              {i === index && <CornerDownLeft className="h-3 w-3 text-muted" />}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-ink-700 bg-ink-900/60 px-3 py-1.5 text-[9.5px] text-muted">
          <span className="flex items-center gap-2">
            <Command className="h-3 w-3" /> Command palette
          </span>
          <span className="flex items-center gap-1.5">
            <ArrowRight className="h-3 w-3" /> open
          </span>
        </div>
      </div>
    </div>
  );
}
