import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import type { Graphic, MatchState, Theme, UserTemplate } from '@/domain/types';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { DISCOVER_CATEGORIES, DISCOVER_PACKS, buildDiscoverTheme, discoverGraphicCategory, type DiscoverPack } from '@/domain/discover';
import { useBootstrap, useInvalidateAll, lastThemeId } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { Badge, Button, EmptyState, Input, Select, toast } from '@/components/ui';
import { cn } from '@/lib/utils';

interface Collection {
  key: string;
  kind: 'bcci' | 'starter' | 'mine';
  name: string;
  tagline: string;
  theme?: Theme;
  pack?: DiscoverPack;
  badge: string;
  coverColor: string;
  palette?: Theme['palette'];
  tags: string[];
}

export function DiscoverPage() {
  const navigate = useNavigate();
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedKey, setSelectedKey] = useState('bcci:bharat-blue');
  const [busy, setBusy] = useState<string | null>(null);

  const packThemes = useMemo(
    () => DISCOVER_PACKS.map((pack) => ({ pack, theme: buildDiscoverTheme(pack) })),
    [],
  );

  const bcciCollections: Collection[] = useMemo(
    () =>
      packThemes.map(({ pack, theme }) => ({
        key: `bcci:${pack.id}`,
        kind: 'bcci',
        name: pack.name,
        tagline: pack.tagline,
        theme,
        pack,
        badge: 'BCCI-inspired',
        coverColor: pack.coverColor,
        palette: pack.palette,
        tags: pack.tags,
      })),
    [packThemes],
  );

  const starterCollections: Collection[] = useMemo(
    () =>
      (data?.themes ?? []).map((theme) => ({
        key: `theme:${theme.id}`,
        kind: 'starter',
        name: theme.name,
        tagline: theme.tagline,
        theme,
        badge: theme.author === 'You' ? 'In workspace' : 'Starter theme',
        coverColor: theme.coverColor ?? theme.palette.accent,
        palette: theme.palette,
        tags: theme.tags,
      })),
    [data?.themes],
  );

  const myTemplates = data?.templates ?? [];
  const collections = [...bcciCollections, ...starterCollections];
  const selected = selectedKey === 'mine' ? undefined : (collections.find((collection) => collection.key === selectedKey) ?? bcciCollections[0] ?? starterCollections[0]);
  const selectedTheme = selected?.theme;
  const selectedMatch = selectedTheme ? defaultMatchForTheme(selectedTheme.id, data?.matches) : undefined;
  const selectedView = useMemo(() => (selectedMatch ? (buildMatchView(selectedMatch) as Record<string, unknown>) : {}), [selectedMatch]);

  const graphics = selectedTheme?.graphics ?? [];
  const filteredGraphics = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return graphics.filter((graphic) => {
      if (category !== 'All' && discoverGraphicCategory(graphic.key) !== category) return false;
      if (needle && !`${graphic.name} ${graphic.key} ${selected?.name ?? ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [graphics, category, query, selected?.name]);

  const filteredTemplates = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return myTemplates.filter((template) => !needle || `${template.name} ${template.category}`.toLowerCase().includes(needle));
  }, [myTemplates, query]);

  const currentTarget = () => data?.themes.find((theme) => theme.id === lastThemeId()) ?? data?.themes[0];

  const addCollection = async (collection: Collection) => {
    if (!collection.pack) return;
    setBusy(collection.key);
    try {
      const saved = await api.createTheme(buildDiscoverTheme(collection.pack));
      await invalidate();
      toast('Collection added', `${saved.name} · ${saved.graphics.length} editable graphics.`, 'ok');
      navigate(`/studio/${saved.id}`);
    } catch (error) {
      toast('Could not add collection', error instanceof Error ? error.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const useGraphic = async (graphic: Graphic, collectionName: string) => {
    const target = currentTarget();
    if (!target) {
      toast('Create a theme first', 'A template needs a theme to live in.', 'error');
      navigate('/themes?create=1');
      return;
    }
    setBusy(graphic.id);
    try {
      const clone = structuredClone(graphic);
      const slug = `${collectionName}-${graphic.key}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 34);
      clone.key = `custom-${slug}-${Date.now().toString(36)}`;
      clone.id = `graphic-${target.id}-${clone.key}`;
      clone.name = `${graphic.name} · ${collectionName}`;
      const next: Theme = {
        ...target,
        graphics: [...target.graphics, clone],
        updatedAt: new Date().toISOString(),
      };
      const saved = await api.updateTheme(target.id, next);
      await invalidate();
      toast('Template added', `${clone.name} copied into ${saved.name}.`, 'ok');
      navigate(`/studio/${saved.id}?graphic=${clone.key}`);
    } catch (error) {
      toast('Could not use template', error instanceof Error ? error.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const useUserTemplate = async (template: UserTemplate) => {
    const target = currentTarget();
    if (!target) {
      toast('Create a theme first', 'A template needs a theme to live in.', 'error');
      navigate('/themes?create=1');
      return;
    }
    setBusy(template.id);
    try {
      const clone = structuredClone(template.graphic);
      clone.key = `custom-${template.id.replace(/[^a-z0-9]+/gi, '-').slice(0, 26)}-${Date.now().toString(36)}`;
      clone.id = `graphic-${target.id}-${clone.key}`;
      clone.name = template.name;
      const saved = await api.updateTheme(target.id, { ...target, graphics: [...target.graphics, clone] });
      await invalidate();
      toast('My template added', `${template.name} copied into ${saved.name}.`, 'ok');
      navigate(`/studio/${saved.id}?graphic=${clone.key}`);
    } catch (error) {
      toast('Could not use template', error instanceof Error ? error.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const selectCollection = (key: string) => {
    setSelectedKey(key);
    setCategory('All');
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#b8862a]/25 bg-[#b8862a]/10 text-[#8a6416]">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Discover</h1>
              <p className="mt-1 text-[11.5px] text-muted">BCCI-inspired broadcast collections and every editable cricket template in one place.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="gold"><Star className="h-2.5 w-2.5" /> BCCI-inspired</Badge>
          <Badge tone="neutral"><ShieldCheck className="h-2.5 w-2.5" /> Original marks only</Badge>
          <Button size="md" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => navigate('/themes')}>My themes</Button>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-[7px] border border-[#b8862a]/25 bg-[#fffaf0] px-3 py-2.5">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a6416]" />
        <p className="text-[10px] leading-relaxed text-[#7a5b13]">
          BCCI-inspired collections are original designs inspired by the visual language of Indian international cricket broadcast. No official BCCI, team, tournament or broadcaster logos, marks or protected assets are included. All crests, players and teams are original placeholder artwork.
        </p>
      </div>

      <section className="mt-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Broadcast collections</p>
            <h2 className="mt-0.5 font-cond text-[24px] font-semibold leading-none text-paper">BCCI-inspired identities</h2>
          </div>
          <p className="max-w-[460px] text-[10px] leading-relaxed text-muted">Each collection is a complete 19-graphic theme. Add one to the workspace, then edit it in Design Studio or export it as a package.</p>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          {bcciCollections.map((collection) => (
            <PackCard
              key={collection.key}
              collection={collection}
              matchView={buildMatchView(defaultMatchForTheme(collection.theme!.id, data?.matches)) as Record<string, unknown>}
              busy={busy === collection.key}
              onAdd={() => void addCollection(collection)}
              onBrowse={() => {
                selectCollection(collection.key);
                document.getElementById('all-templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          ))}
        </div>
      </section>

      {starterCollections.length > 0 && (
        <section className="mt-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">In the workspace</p>
              <h2 className="mt-0.5 font-cond text-[24px] font-semibold leading-none text-paper">Starter collections</h2>
            </div>
            <Button size="xs" variant="ghost" onClick={() => navigate('/themes')} icon={<ArrowRight className="h-3 w-3" />}>All themes</Button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {starterCollections.map((collection) => (
              <button
                key={collection.key}
                onClick={() => {
                  selectCollection(collection.key);
                  document.getElementById('all-templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="group overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850 text-left transition-colors hover:border-select/40"
              >
                <div className="relative aspect-[16/8] overflow-hidden bg-[#05080b]">
                  <BroadcastBackdrop />
                  {collection.theme?.graphics[0] && (
                    <ScaledStage graphic={collection.theme.graphics[0]} data={buildMatchView(defaultMatchForTheme(collection.theme.id, data?.matches)) as Record<string, unknown>} playing={false} loop={false} mode="preview" className="absolute inset-0" />
                  )}
                </div>
                <div className="p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: collection.coverColor }} />
                    <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-paper">{collection.name}</p>
                    <ChevronRight className="h-3 w-3 text-muted" />
                  </div>
                  <p className="mt-0.5 text-[9px] text-muted">{collection.theme?.graphics.length ?? 0} templates · {collection.badge}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {myTemplates.length > 0 && (
        <section className="mt-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Your library</p>
              <h2 className="mt-0.5 font-cond text-[24px] font-semibold leading-none text-paper">My templates</h2>
            </div>
            <p className="text-[10px] text-muted">{myTemplates.length} saved template{myTemplates.length === 1 ? '' : 's'} across the workspace</p>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {myTemplates.slice(0, 8).map((template) => (
              <article key={template.id} className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
                <div className="relative aspect-[16/8] overflow-hidden bg-[#05080b]">
                  <BroadcastBackdrop />
                  <ScaledStage graphic={template.graphic} data={viewForGraphic(template.graphic.key, data?.matches)} playing={false} loop={false} mode="preview" className="absolute inset-0" />
                  <Badge tone="cyan" className="absolute left-1.5 top-1.5">My template</Badge>
                </div>
                <div className="flex items-center gap-2 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10.5px] font-medium text-paper">{template.name}</p>
                    <p className="text-[8.5px] text-muted">{template.category} · {template.graphic.elements.length} layers</p>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => void useUserTemplate(template)} loading={busy === template.id}>Use</Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section id="all-templates" className="mt-6 scroll-mt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Everything, editable</p>
            <h2 className="mt-0.5 font-cond text-[26px] font-semibold leading-none text-paper">All templates</h2>
          </div>
          <p className="max-w-[520px] text-[10px] leading-relaxed text-muted">Switch between collections, then copy any graphic into the theme you are working on. The copy stays editable in Design Studio.</p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[7px] border border-ink-700 bg-ink-850 p-2.5">
          <Select
            value={selectedKey}
            onChange={(event) => selectCollection(event.target.value)}
            className="h-8 w-[230px] text-[10.5px]"
          >
            <optgroup label="BCCI-inspired">
              {bcciCollections.map((collection) => <option key={collection.key} value={collection.key}>{collection.name}</option>)}
            </optgroup>
            <optgroup label="Starter themes">
              {starterCollections.map((collection) => <option key={collection.key} value={collection.key}>{collection.name}</option>)}
            </optgroup>
            {myTemplates.length > 0 && <optgroup label="My templates"><option value="mine">My templates</option></optgroup>}
          </Select>
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search templates" className="h-8 pl-7 text-[10.5px]" />
          </div>
          {selected?.kind === 'bcci' && (
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void addCollection(selected)} loading={busy === selected.key}>Add collection</Button>
          )}
          {selected?.kind === 'starter' && selected.theme && (
            <Button size="sm" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => navigate(`/studio/${selected.theme!.id}`)}>Open theme</Button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1">
          {DISCOVER_CATEGORIES.map((entry) => (
            <button
              key={entry}
              onClick={() => setCategory(entry)}
              className={cn(
                'h-6 rounded-[4px] border px-2 text-[9.5px] font-medium transition-colors',
                category === entry ? 'border-select/40 bg-select/10 text-select' : 'border-ink-700 bg-ink-850 text-muted hover:border-ink-600 hover:text-paper',
              )}
            >
              {entry}
            </button>
          ))}
          {selected && <span className="ml-auto text-[9px] text-muted">{selected.kind === 'starter' ? 'In workspace' : selected.badge} · 19 editable templates</span>}
        </div>

        {selectedKey === 'mine' ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                name={template.name}
                categoryLabel={template.category}
                graphic={template.graphic}
                data={viewForGraphic(template.graphic.key, data?.matches)}
                onUse={() => void useUserTemplate(template)}
                busy={busy === template.id}
              />
            ))}
            {!filteredTemplates.length && <div className="col-span-full"><EmptyState icon={<Compass className="h-6 w-6" />} title="No saved templates" description="Save a graphic from Design Studio to see it here." /></div>}
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredGraphics.map((graphic) => (
              <TemplateCard
                key={graphic.key}
                name={graphic.name}
                categoryLabel={discoverGraphicCategory(graphic.key)}
                graphic={graphic}
                data={designView(graphic.key, selectedView)}
                onUse={() => void useGraphic(graphic, selected?.name ?? 'Discover')}
                busy={busy === graphic.id}
              />
            ))}
            {!filteredGraphics.length && <div className="col-span-full"><EmptyState icon={<Search className="h-6 w-6" />} title="No templates match" description="Try another category or clear the search." /></div>}
          </div>
        )}
      </section>
    </div>
  );
}

function PackCard({
  collection,
  matchView,
  busy,
  onAdd,
  onBrowse,
}: {
  collection: Collection;
  matchView: Record<string, unknown>;
  busy: boolean;
  onAdd: () => void;
  onBrowse: () => void;
}) {
  const preview = collection.theme?.graphics.find((graphic) => graphic.key === 'scoreboard') ?? collection.theme?.graphics[0];
  return (
    <article className="group overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 transition-colors hover:border-[#b8862a]/40">
      <div className="relative aspect-[16/8] overflow-hidden bg-[#05080b]">
        <BroadcastBackdrop />
        {preview && <ScaledStage graphic={preview} data={designView(preview.key, matchView)} playing={false} loop={false} mode="preview" className="absolute inset-0" />}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent" />
        <Badge tone="gold" className="absolute left-2 top-2">{collection.badge}</Badge>
        <span className="absolute bottom-2 right-2 rounded-[2px] bg-black/60 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-white/70">19 graphics</span>
      </div>
      <div className="p-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: collection.coverColor }} />
          <h3 className="min-w-0 flex-1 truncate text-[12px] font-semibold text-paper">{collection.name}</h3>
          <Badge tone="neutral">Free</Badge>
        </div>
        <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted">{collection.tagline}</p>
        <div className="mt-2 flex gap-1">
          {collection.palette && [collection.palette.bg, collection.palette.accent, collection.palette.accent2, collection.palette.ink].map((color, index) => (
            <span key={index} className="h-3.5 flex-1 rounded-[2px] border border-white/10" style={{ background: color }} />
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <Button size="xs" variant="primary" onClick={onAdd} loading={busy} icon={<Plus className="h-3 w-3" />}>Add to workspace</Button>
          <Button size="xs" variant="ghost" onClick={onBrowse} icon={<Layers className="h-3 w-3" />}>Browse templates</Button>
        </div>
      </div>
    </article>
  );
}

function TemplateCard({
  name,
  categoryLabel,
  graphic,
  data,
  onUse,
  busy,
}: {
  name: string;
  categoryLabel: string;
  graphic: Graphic;
  data: Record<string, unknown>;
  onUse: () => void;
  busy: boolean;
}) {
  return (
    <article className="group overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850 transition-colors hover:border-select/40">
      <div className="relative aspect-[16/8] overflow-hidden bg-[#05080b]">
        <div className="absolute inset-0 opacity-70" style={{ background: 'radial-gradient(70% 65% at 50% 40%, rgba(40,100,100,.22), transparent 75%)' }} />
        <ScaledStage graphic={graphic} data={data} playing={false} loop={false} mode="preview" className="absolute inset-0" />
        <Badge tone="neutral" className="absolute left-1.5 top-1.5 bg-black/55 text-white/80 border-white/15">{categoryLabel}</Badge>
        <span className="absolute right-1.5 top-1.5 rounded-[2px] bg-black/55 px-1 py-px text-[7.5px] uppercase tracking-[0.06em] text-white/55">{graphic.animations.length} tracks</span>
      </div>
      <div className="flex items-center gap-2 p-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10.5px] font-medium text-paper">{name}</p>
          <p className="text-[8.5px] text-muted">{graphic.elements.length} editable layers · one-shot motion</p>
        </div>
        <Button size="xs" variant="outline" onClick={onUse} loading={busy} icon={<Sparkles className="h-3 w-3" />}>Use</Button>
      </div>
    </article>
  );
}

function viewForGraphic(key: string, matches?: MatchState[]): Record<string, unknown> {
  const match = matches?.find((entry) => entry.id === 'match-1') ?? matches?.[0];
  if (!match) return {};
  return designView(key, buildMatchView(match) as Record<string, unknown>);
}
