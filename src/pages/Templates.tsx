import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Layers, LayoutTemplate, Plus, Search, Sparkles, Wand2 } from 'lucide-react';
import type { Graphic, Theme, ThemeAccess, UserTemplate } from '@/domain/types';
import { useBootstrap, useInvalidateAll, rememberTheme } from '@/hooks/useStudio';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { Badge, Button, EmptyState, Input, Tabs, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { cn, uid } from '@/lib/utils';

/** Category → graphic keys. `null` means everything, an empty list means no theme graphics. */
const CATEGORY_KEYS: Record<string, readonly string[] | null> = {
  all: null,
  scoreboards: ['scoreboard', 'compact-scoreboard'],
  players: ['player-intro', 'playing-xi', 'team-intro', 'team-compare'],
  summaries: ['batting-summary', 'bowling-summary', 'points-table', 'match-info', 'toss', 'match-result', 'innings-break', 'strategic-timeout'],
  events: ['event-four', 'event-six', 'event-wicket', 'event-milestone'],
  replays: ['replay', 'replay-in', 'replay-overlay', 'replay-out', 'replay-card'],
  mine: [],
};

const CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All templates' },
  { id: 'scoreboards', label: 'Scoreboards' },
  { id: 'players', label: 'Players & teams' },
  { id: 'summaries', label: 'Summaries' },
  { id: 'events', label: 'Events' },
  { id: 'replays', label: 'Replays' },
  { id: 'mine', label: 'My templates' },
];

interface GalleryItem {
  key: string;
  theme: Theme;
  graphic: Graphic;
  access?: ThemeAccess;
}

function canOpenDirectly(access?: ThemeAccess) {
  return access?.role === 'owner' || access?.role === 'editor';
}

export function TemplatesPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useBootstrap();
  const invalidate = useInvalidateAll();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);

  const themes = data?.themes ?? [];
  const userTemplates = data?.templates ?? [];
  const matches = data?.matches;

  const themeViews = useMemo(() => {
    const out: Record<string, Record<string, unknown>> = {};
    for (const theme of themes) {
      out[theme.id] = buildMatchView(defaultMatchForTheme(theme.id, matches)) as Record<string, unknown>;
    }
    return out;
  }, [themes, matches]);

  const templateView = useMemo(
    () => buildMatchView(defaultMatchForTheme('preview', matches)) as Record<string, unknown>,
    [matches],
  );

  const keys = CATEGORY_KEYS[category] ?? null;

  const items = useMemo<GalleryItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: GalleryItem[] = [];
    for (const theme of themes) {
      for (const graphic of theme.graphics) {
        if (keys && !keys.includes(graphic.key)) continue;
        if (
          q &&
          !`${graphic.name} ${graphic.key} ${graphic.category} ${theme.name} ${theme.tags.join(' ')}`.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({
          key: `${theme.id}:${graphic.key}`,
          theme,
          graphic,
          access: data?.themeAccess?.[theme.id],
        });
      }
    }
    return list;
  }, [themes, data?.themeAccess, keys, query]);

  const templates = useMemo(() => {
    if (category !== 'all' && category !== 'mine') return [];
    const q = query.trim().toLowerCase();
    return userTemplates.filter((t) => !q || `${t.name} ${t.category} ${t.description ?? ''}`.toLowerCase().includes(q));
  }, [userTemplates, category, query]);

  const openTemplate = async (item: GalleryItem) => {
    if (canOpenDirectly(item.access)) {
      rememberTheme(item.theme.id);
      navigate(`/studio/${item.theme.id}?graphic=${item.graphic.key}`);
      return;
    }
    setBusy(item.key);
    try {
      const copy = await api.duplicateTheme(item.theme.id, `${item.theme.name} copy`);
      await invalidate();
      rememberTheme(copy.id);
      toast('Template ready', `${item.graphic.name} copied into your workspace.`, 'ok');
      navigate(`/studio/${copy.id}?graphic=${item.graphic.key}`);
    } catch (err) {
      toast('Could not use template', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const openUserTemplate = async (template: UserTemplate) => {
    const busyKey = `tpl:${template.id}`;
    setBusy(busyKey);
    try {
      const created = await api.createTheme({ name: `${template.name} design`, fresh: true });
      const clone = structuredClone(template.graphic);
      clone.id = uid('graphic');
      clone.key = `custom-tpl-${Date.now().toString(36)}`;
      clone.name = template.name;
      await api.updateTheme(created.id, { patchGraphics: [clone] });
      await invalidate();
      rememberTheme(created.id);
      toast('Template ready', `${template.name} opened in a new design.`, 'ok');
      navigate(`/studio/${created.id}?graphic=${clone.key}`);
    } catch (err) {
      toast('Could not use template', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const total = items.length + templates.length;
  const showThemeGrid = category !== 'mine';
  const showUserSection = templates.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="rounded-[10px] border border-ink-700 bg-ink-850 p-5 lg:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
              <LayoutTemplate className="h-3.5 w-3.5" /> Template gallery
            </p>
            <h1 className="mt-1.5 font-cond text-[36px] font-semibold leading-none tracking-[-0.01em] text-paper lg:text-[42px]">
              What do you want to make?
            </h1>
            <p className="mt-2 max-w-[620px] text-[12.5px] leading-relaxed text-muted">
              Pick a ready-made broadcast graphic, then make it yours. Starter templates open as an editable copy in your
              workspace — your edits never touch the original.
            </p>
          </div>
          <Button variant="outline" size="md" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/themes?create=1')}>
            Blank theme
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] max-w-[520px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates: scoreboard, wicket, player intro…"
              className="h-9 pl-8 text-[12px]"
            />
          </div>
          <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-muted">
            <Layers className="h-3.5 w-3.5" /> {total} template{total === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-ink-700/80 pb-2">
        <Tabs
          tabs={CATEGORIES.map((c) => ({
            value: c.id,
            label: c.label,
            ...(c.id === 'mine' ? { count: userTemplates.length } : {}),
          }))}
          value={category}
          onChange={setCategory}
          className="border-none"
        />
      </div>

      {isLoading ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
              <div className="aspect-video animate-pulse bg-ink-800" />
              <div className="space-y-2 p-2.5">
                <div className="h-3 w-2/3 animate-pulse rounded bg-ink-800" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-ink-800" />
              </div>
            </div>
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState
          icon={<LayoutTemplate className="h-6 w-6" />}
          title={query.trim() ? 'No templates match that search' : 'Nothing here yet'}
          description={
            query.trim()
              ? 'Try a different word, or clear the search to see every template.'
              : 'Create a theme to generate the starter graphics, or save a graphic you like from the studio.'
          }
          action={
            query.trim() ? (
              <Button variant="outline" onClick={() => { setQuery(''); setCategory('all'); }}>Clear search</Button>
            ) : (
              <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => navigate('/themes?create=1')}>
                New theme
              </Button>
            )
          }
        />
      ) : (
        <>
          {showUserSection && (
            <section className="mt-5">
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-paper">
                    <Sparkles className="h-3.5 w-3.5 text-select" /> My templates
                  </h2>
                  <p className="text-[12px] text-muted">Graphics you saved from the studio. Use one to start a fresh design.</p>
                </div>
                <span className="text-[11.5px] tabular-nums text-muted">{templates.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {templates.map((tpl) => {
                  const busyKey = `tpl:${tpl.id}`;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={busy === busyKey}
                      onClick={() => void openUserTemplate(tpl)}
                      className={cn(
                        'group flex flex-col overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-select/50 hover:shadow-[0_12px_30px_rgba(20,24,33,0.10)]',
                        busy === busyKey && 'pointer-events-none opacity-60',
                      )}
                    >
                      <span className="relative block aspect-video overflow-hidden border-b border-ink-700/80">
                        <BroadcastBackdrop tone={tpl.sourceThemeId === 'theme-stadium-edge' ? 'warm' : 'night'} />
                        <ScaledStage
                          graphic={tpl.graphic}
                          data={designView(tpl.graphic.key, templateView)}
                          playing={false}
                          loop={false}
                          mode="preview"
                          className="absolute inset-0"
                        />
                        <span className="absolute left-2 top-2 flex items-center gap-1">
                          <Badge tone="cyan" className="border-white/15 bg-black/50 text-white/90 backdrop-blur-[2px]">My template</Badge>
                          <Badge tone="neutral" className="border-white/15 bg-black/50 text-white/90 backdrop-blur-[2px]">{tpl.category}</Badge>
                        </span>
                        <span className="absolute inset-x-0 bottom-0 flex translate-y-1.5 items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                          <span className="flex items-center gap-1.5 text-[12px] font-medium text-white">
                            <Wand2 className="h-3 w-3" /> {busy === busyKey ? 'Preparing…' : 'Use template'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-white/80" />
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-2 px-2.5 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-medium text-paper">{tpl.name}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted">
                            {tpl.graphic.elements.length} layers · {tpl.graphic.animations.length} tracks
                          </span>
                        </span>
                        <span className="shrink-0 rounded-[3px] border border-ink-700 bg-ink-900 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.06em] text-muted">Use</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {showThemeGrid && (
            <section className="mt-5">
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-paper">Broadcast templates</h2>
                  <p className="text-[12px] text-muted">
                    Ready-made graphics wired to live match data, animation and OBS output.
                  </p>
                </div>
                <span className="text-[11.5px] tabular-nums text-muted">{items.length}</span>
              </div>
              {items.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-ink-600 px-4 py-8 text-center text-[12px] text-muted">
                  No templates match this category{query.trim() ? ' and search' : ''}.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {items.map((item) => {
                    const direct = canOpenDirectly(item.access);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={busy === item.key}
                        onClick={() => void openTemplate(item)}
                        className={cn(
                          'group flex flex-col overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-select/50 hover:shadow-[0_12px_30px_rgba(20,24,33,0.10)]',
                          busy === item.key && 'pointer-events-none opacity-60',
                        )}
                      >
                        <span className="relative block aspect-video overflow-hidden border-b border-ink-700/80">
                          <BroadcastBackdrop tone={item.theme.archetype === 'stadium' ? 'warm' : 'night'} />
                          <ScaledStage
                            graphic={item.graphic}
                            data={designView(item.graphic.key, themeViews[item.theme.id] ?? {})}
                            playing={false}
                            loop={false}
                            mode="preview"
                            className="absolute inset-0"
                          />
                          <span className="absolute left-2 top-2 flex items-center gap-1">
                            <Badge tone="neutral" className="border-white/15 bg-black/50 text-white/90 backdrop-blur-[2px]">{item.theme.name}</Badge>
                            {item.access?.source === 'library' && (
                              <Badge tone="cyan" className="border-white/15 bg-black/50 text-white/90 backdrop-blur-[2px]">Starter</Badge>
                            )}
                          </span>
                          <span className="absolute inset-x-0 bottom-0 flex translate-y-1.5 items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                            <span className="flex items-center gap-1.5 text-[12px] font-medium text-white">
                              <Wand2 className="h-3 w-3" /> {busy === item.key ? 'Preparing…' : direct ? 'Open in studio' : 'Use template'}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-white/80" />
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <span className="min-w-0">
                            <span className="block truncate text-[12.5px] font-medium text-paper">{item.graphic.name}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted">
                              {item.theme.name} · {item.graphic.elements.length} layers
                            </span>
                          </span>
                          <span className="shrink-0 rounded-[3px] border border-ink-700 bg-ink-900 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.06em] text-muted">
                            {direct ? 'Edit' : 'Use'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
