import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Layers, Plus, ScanLine, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import type { Theme } from '@/domain/types';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { defaultMatchForTheme } from '@/domain/match';
import { api } from '@/lib/api';
import { buildThemePackage } from '@/lib/packageIO';
import { PRESET_PALETTES, FRESH_START } from '@/domain/themes';
import { ThemeCard, ThemeCardMenu } from '@/components/ThemeCard';
import { Badge, Button, EmptyState, Field, Input, Modal, Textarea, Tabs, toast } from '@/components/ui';
import { cn, downloadBlob, formatDate } from '@/lib/utils';

export function ThemesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading } = useBootstrap();
  const invalidate = useInvalidateAll();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Theme | null>(null);
  const [name, setName] = useState('Untitled Theme');
  const [archetype, setArchetype] = useState<Theme['archetype']>('neon');
  const [fresh, setFresh] = useState(false);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const themes = data?.themes ?? [];
  const filtered = useMemo(() => {
    let list = [...themes].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
    if (filter === 'published') list = list.filter((t) => t.status === 'published');
    if (filter === 'draft') list = list.filter((t) => t.status === 'draft');
    if (filter === 'custom') list = list.filter((t) => t.author === 'You');
    if (query.trim()) list = list.filter((t) => `${t.name} ${t.tags.join(' ')} ${t.archetype}`.toLowerCase().includes(query.toLowerCase()));
    return list;
  }, [themes, filter, query]);

  const create = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const theme = await api.createTheme({
        name: name.trim(),
        description: description.trim() || undefined,
        ...(fresh ? { fresh: true } : { archetype }),
      });
      await invalidate();
      setCreateOpen(false);
      toast('Theme created', `${theme.name} · ${theme.graphics.length} graphics generated.`);
      navigate(`/studio/${theme.id}`);
    } catch (err) {
      toast('Could not create theme', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setCreating(false);
    }
  };

  const duplicate = async (theme: Theme) => {
    setBusy(theme.id);
    try {
      const copy = await api.duplicateTheme(theme.id);
      await invalidate();
      toast('Theme duplicated', copy.name);
    } catch (err) {
      toast('Duplicate failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const exportTheme = async (theme: Theme) => {
    const match = defaultMatchForTheme(theme.id, data?.matches);
    setBusy(theme.id);
    try {
      const result = await buildThemePackage(theme, match);
      if (!result.validation.ok) {
        toast('Export blocked', result.validation.errors[0]?.message ?? 'Validate the package and repair missing files first.', 'error');
        return;
      }
      downloadBlob(result.blob, result.filename);
      await api.createExport({ themeId: theme.id, themeName: theme.name, version: theme.version, filename: result.filename, size: `${(result.size / 1024 / 1024).toFixed(2)} MB` });
      await invalidate();
      toast('Package exported', `${result.filename} · ${(result.size / 1024 / 1024).toFixed(2)} MB`, 'ok');
    } catch (err) {
      toast('Export failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteTheme(deleteTarget.id);
      await invalidate();
      toast('Theme deleted', deleteTarget.name);
      setDeleteTarget(null);
    } catch (err) {
      toast('Delete failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">My Themes</h1>
          <p className="mt-1.5 text-[11.5px] text-muted">{themes.length} complete identities · {themes.reduce((n, t) => n + t.graphics.length, 0)} graphics · {themes.reduce((n, t) => n + t.graphics.reduce((m, g) => m + g.elements.length, 0), 0)} editable layers</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="md" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => navigate('/packages?import=1')}>Import package</Button>
          <Button variant="outline" size="md" icon={<ScanLine className="h-3.5 w-3.5" />} onClick={() => navigate('/generate')}>From image</Button>
          <Button variant="primary" size="md" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>New theme</Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-ink-700/80 pb-2">
        <Tabs
          tabs={[
            { value: 'all', label: 'All themes', count: themes.length },
            { value: 'published', label: 'Published', count: themes.filter((t) => t.status === 'published').length },
            { value: 'draft', label: 'Drafts', count: themes.filter((t) => t.status === 'draft').length },
            { value: 'custom', label: 'Created by you', count: themes.filter((t) => t.author === 'You').length },
          ]}
          value={filter}
          onChange={setFilter}
          className="border-none"
        />
        <div className="relative ml-auto w-[240px]">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search themes, tags, style" className="h-7 pl-7 text-[11px]" />
        </div>
      </div>

      {isLoading ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[16/11] animate-pulse rounded-[8px] border border-ink-700 bg-ink-850" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="No themes match this view"
          description="Create a complete theme from scratch or clear the search filter."
          action={<Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateOpen(true)}>New theme</Button>}
        />
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((theme) => (
            <div key={theme.id} className={cn(busy === theme.id && 'pointer-events-none opacity-60')}>
              <ThemeCard
                theme={theme}
                match={defaultMatchForTheme(theme.id, data?.matches)}
                menu={
                  <ThemeCardMenu
                    onOpen={() => navigate(`/studio/${theme.id}`)}
                    onPreview={() => window.open(`/output/${theme.id}`, '_blank')}
                    onDuplicate={() => void duplicate(theme)}
                    onExport={() => void exportTheme(theme)}
                    onDelete={() => setDeleteTarget(theme)}
                  />
                }
              />
            </div>
          ))}
          <button
            onClick={() => setCreateOpen(true)}
            className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-ink-600 bg-ink-850/30 text-muted transition-colors hover:border-accent/40 hover:bg-ink-850 hover:text-paper"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-600 bg-ink-800"><Plus className="h-4 w-4" /></span>
            <span className="text-[11.5px] font-medium">Create a new identity</span>
            <span className="max-w-[220px] text-center text-[9.5px] leading-relaxed text-muted">19 data-bound graphics, editable motion and a validated package.</span>
          </button>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a cricket theme"
        description="Start from a complete broadcast system or a blank canvas, then edit every layer in the studio."
        width="max-w-[620px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void create()} loading={creating} icon={<Sparkles className="h-3.5 w-3.5" />}>Create theme</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Theme name"><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
          <div>
            <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">Starting point</p>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_PALETTES.map((preset) => (
                <button
                  key={preset.archetype}
                  onClick={() => {
                    setFresh(false);
                    setArchetype(preset.archetype);
                  }}
                  className={cn(
                    'rounded-[6px] border p-2.5 text-left transition-colors',
                    !fresh && archetype === preset.archetype ? 'border-accent/60 bg-accent/5' : 'border-ink-700 bg-ink-850 hover:border-ink-600',
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {[preset.palette.bg, preset.palette.accent, preset.palette.accent2, preset.palette.ink].map((c, i) => (
                      <span key={i} className="h-3 w-3 rounded-full border border-white/10" style={{ background: c }} />
                    ))}
                    {!fresh && archetype === preset.archetype && <Badge tone="accent" className="ml-auto">Selected</Badge>}
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-paper">{preset.name}</p>
                  <p className="mt-0.5 text-[9px] text-muted">{preset.fonts.display} · {preset.fonts.body}</p>
                </button>
              ))}
            </div>
            <button
              onClick={() => setFresh(true)}
              className={cn(
                'mt-2 flex w-full items-center gap-2.5 rounded-[6px] border p-2.5 text-left transition-colors',
                fresh ? 'border-accent/60 bg-accent/5' : 'border-ink-700 bg-ink-850 hover:border-ink-600',
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border border-ink-600 bg-ink-800 text-muted">
                <Plus className="h-3.5 w-3.5" />
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                {[FRESH_START.palette.bg, FRESH_START.palette.accent, FRESH_START.palette.accent2, FRESH_START.palette.ink].map((c, i) => (
                  <span key={i} className="h-3 w-3 rounded-full border border-white/10" style={{ background: c }} />
                ))}
                <span className="ml-2 min-w-0">
                  <span className="block text-[11px] font-medium text-paper">Fresh start</span>
                  <span className="mt-0.5 block text-[9px] text-muted">Blank canvas · neutral palette and type, no preset styling</span>
                </span>
              </span>
              {fresh && <Badge tone="accent">Selected</Badge>}
            </button>
          </div>
          <Field label="Description" hint="optional"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this identity for? Venue, league, tone…" /></Field>
          <button
            onClick={() => {
              setCreateOpen(false);
              navigate('/generate');
            }}
            className="flex w-full items-center gap-2.5 rounded-[6px] border border-select/30 bg-select/5 p-2.5 text-left transition-colors hover:border-select/55 hover:bg-select/10"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-select/25 bg-ink-850 text-select"><ScanLine className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-paper">Or reconstruct from reference images</span>
              <span className="block text-[9px] leading-snug text-muted">Upload scoreboard or broadcast screenshots. Build an editable 19-graphic theme and validated package.</span>
            </span>
            <span className="text-[9px] font-medium uppercase tracking-[0.06em] text-select">Open</span>
          </button>
          <div className="rounded-[4px] border border-ink-700 bg-ink-850 p-2 text-[9.5px] leading-relaxed text-muted">
            The new theme is scaffolded with a main scoreboard, compact scoreboard, batting and bowling summaries, player/team intros, comparison, XI, points table, toss, result, match info and six event graphics. Everything is editable.
          </div>
        </div>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete theme"
        description={deleteTarget ? `${deleteTarget.name} will be removed from this workspace. Marketplace listings are kept but will no longer resolve to a theme.` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void remove()} icon={<Trash2 className="h-3.5 w-3.5" />}>Delete theme</Button>
          </>
        }
      >
        <p className="text-[11px] leading-relaxed text-muted">This cannot be undone from the UI. Export the package first if you want a durable copy.</p>
      </Modal>
    </div>
  );
}
