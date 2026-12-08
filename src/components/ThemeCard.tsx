import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MoreHorizontal, PenTool, Play, Star } from 'lucide-react';
import type { MatchState, Theme, ThemeAccess } from '@/domain/types';
import { buildMatchView } from '@/domain/match';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { Badge, Menu, MenuItem, MenuSeparator } from '@/components/ui';
import { cn, formatDate } from '@/lib/utils';
import { coverDataUrl } from '@/lib/covers';

export function ThemeCard({
  theme,
  match,
  menu,
  className,
  compact,
  featured,
  access,
}: {
  theme: Theme;
  match?: MatchState;
  menu?: React.ReactNode;
  className?: string;
  compact?: boolean;
  featured?: boolean;
  access?: ThemeAccess;
}) {
  const graphic = theme.graphics.find((g) => g.key === 'scoreboard') ?? theme.graphics[0];
  const view = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const cover = useMemo(() => coverDataUrl(theme, view), [theme, view]);

  return (
    <Link
      to={`/studio/${theme.id}?graphic=scoreboard`}
      className={cn(
        'group block overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 transition-colors duration-150 hover:border-ink-600',
        featured && 'border-ink-600',
        className,
      )}
    >
      <div className="relative aspect-video overflow-hidden border-b border-ink-700/80">
        <BroadcastBackdrop tone={theme.archetype === 'stadium' ? 'warm' : 'night'} />
        {graphic ? (
          <ScaledStage graphic={graphic} data={view} playing={false} loop={false} mode="preview" className="absolute inset-0" />
        ) : (
          <img src={cover} alt={theme.name} className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          <div className="flex items-center gap-1">
            <Badge tone="neutral" className="bg-black/50 text-white/90 border-white/15 backdrop-blur-[2px]">{theme.archetype}</Badge>
            {theme.status === 'published' ? <Badge tone="ok" className="bg-black/50 text-white/90 border-white/15 backdrop-blur-[2px]">Published</Badge> : <Badge tone="accent" className="bg-black/50 text-white/90 border-white/15 backdrop-blur-[2px]">Draft</Badge>}
            {access && access.source !== 'owned' && (
              <Badge tone={access.role === 'editor' ? 'cyan' : 'neutral'} className="bg-black/50 text-white/90 border-white/15 backdrop-blur-[2px]">
                {access.source === 'library' ? 'Library' : access.role === 'editor' ? 'Shared · Editor' : 'Shared · View'}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            {theme.starred && <Star className="h-3 w-3 fill-[#e7c56b] text-[#e7c56b] drop-shadow" />}
            {menu && (
              <span
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                {menu}
              </span>
            )}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex translate-y-2 items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-white">
            <PenTool className="h-3 w-3" /> Open in studio
          </span>
          <span className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.08em] text-white/70">
            <Play className="h-3 w-3" /> {theme.graphics.length} graphics
          </span>
        </div>
      </div>
      <div className={cn('px-3', compact ? 'py-2.5' : 'py-3')}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[13.5px] font-semibold text-paper">{theme.name}</h3>
            <p className="mt-0.5 truncate text-[12px] text-muted">{theme.tagline}</p>
          </div>
          <span className="shrink-0 text-[12px] tabular-nums text-muted">v{theme.version}</span>
        </div>
        {!compact && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-700/60 pt-2 text-[12px] uppercase tracking-[0.04em] text-muted">
            <span>{theme.graphics.length} graphics</span>
            <span className="h-2.5 w-px bg-ink-700" />
            <span>{theme.graphics.reduce((n, g) => n + g.elements.length, 0)} layers</span>
            <span className="h-2.5 w-px bg-ink-700" />
            <span>{theme.license}</span>
            <span className="ml-auto text-[12px] normal-case tracking-normal text-muted">{formatDate(theme.updatedAt)}</span>
          </div>
        )}
      </div>
    </Link>
  );
}

export function ThemeCardMenu({
  onOpen,
  onDuplicate,
  onExport,
  onDelete,
  onPreview,
}: {
  onOpen: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete?: () => void;
  onPreview?: () => void;
}) {
  return (
    <Menu
      trigger={
        <button className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-white/10 bg-black/40 text-white/80 hover:bg-black/60 hover:text-white" aria-label="Theme actions">
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      }
    >
      <MenuItem icon={<PenTool className="h-3 w-3" />} onClick={onOpen}>Open in studio</MenuItem>
      {onPreview && <MenuItem icon={<ExternalLink className="h-3 w-3" />} onClick={onPreview}>Open output</MenuItem>}
      <MenuItem icon={<Play className="h-3 w-3" />} onClick={onDuplicate}>Duplicate theme</MenuItem>
      <MenuItem icon={<ExternalLink className="h-3 w-3" />} onClick={onExport}>Export package</MenuItem>
      {onDelete && (
        <>
          <MenuSeparator />
          <MenuItem destructive onClick={onDelete}>Delete theme</MenuItem>
        </>
      )}
    </Menu>
  );
}
