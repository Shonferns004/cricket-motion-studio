import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clapperboard,
  Cloud,
  CloudOff,
  ExternalLink,
  Eye,
  Grid3x3,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Redo2,
  RefreshCw,
  Save,
  Scan,
  Share2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GraphicKey, SceneElement, Theme } from '@/domain/types';
import { GRAPHIC_LABELS, GRAPHIC_KEYS } from '@/domain/types';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { useBootstrap, findTheme, rememberTheme } from '@/hooks/useStudio';
import { useEditor } from '@/store/editorStore';
import { EditorCanvas } from '@/components/studio/EditorCanvas';
import { LeftDock } from '@/components/studio/LeftDock';
import { Inspector } from '@/components/studio/Inspector';
import { Timeline } from '@/components/studio/Timeline';
import { Badge, Button, IconButton, Select, toast } from '@/components/ui';
import { ShareThemeDialog } from '@/components/ShareThemeDialog';
import { api, type BootstrapData } from '@/lib/api';
import { useAuth, initialsOf } from '@/lib/auth';
import { onRealtime } from '@/lib/realtime';
import { joinThemePresence, type PresenceMember } from '@/lib/presence';
import { useQueryClient } from '@tanstack/react-query';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { cn, relativeTime } from '@/lib/utils';

function countLayers(elements: SceneElement[]): number {
  return elements.reduce((sum, el) => sum + 1 + (el.children?.length ? countLayers(el.children) : 0), 0);
}

function PreviewOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useEditor((s) => s.theme);
  const graphic = useEditor((s) => {
    const t = s.theme;
    return t?.graphics.find((g) => g.key === s.activeGraphicKey) ?? t?.graphics[0] ?? null;
  });
  const { data } = useBootstrap();
  const [playing, setPlaying] = useState(true);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (open) {
      setPlaying(true);
      setKey((k) => k + 1);
    }
  }, [open]);
  if (!open || !theme || !graphic) return null;
  const match = defaultMatchForTheme(theme.id, data?.matches);
  const matchView = buildMatchView(match);
  const previewView = designView(graphic.key, matchView as Record<string, unknown>);
  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-[#040608]">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-white/10 bg-ink-900 px-4">
        <Eye className="h-4 w-4 text-live" />
        <div>
          <p className="text-[11.5px] font-medium text-paper">Broadcast preview · {graphic.name}</p>
          <p className="text-[12px] text-muted">{theme.name} · 1920 × 1080 · alpha output</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Pause' : 'Play'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => { setKey((k) => k + 1); setPlaying(true); }}>Replay</Button>
          <a href={`/output/${theme.id}?graphic=${graphic.key}`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />}>Open output URL</Button>
          </a>
          <IconButton label="Close preview" onClick={onClose}><X className="h-4 w-4" /></IconButton>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="absolute inset-0">
          <BroadcastBackdrop />
        </div>
        <div className="relative w-full max-w-[1600px]">
          <ScaledStage graphic={graphic} data={previewView} playing={playing} loop={false} mode="preview" playKey={key} onComplete={() => setPlaying(false)} palette={theme.palette} />
        </div>
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-[4px] border border-white/10 bg-black/50 px-3 py-1.5 text-[12px] uppercase tracking-[0.1em] text-white/60">
          <span>Safe area on</span>
          <span>OBS browser source source URL ready</span>
          <span className="text-white/40">Press Esc to close</span>
        </div>
      </div>
    </div>
  );
}

function ReadOnlyStudio({
  theme,
  graphic,
  access,
  matches,
  collaborators,
  viewerId,
}: {
  theme: Theme;
  graphic: Theme['graphics'][number];
  access: { role: 'owner' | 'editor' | 'viewer'; source: 'owned' | 'shared' | 'library'; ownerName?: string };
  matches: import('@/domain/types').MatchState[] | undefined;
  collaborators: PresenceMember[];
  viewerId?: string;
}) {
  const navigate = useNavigate();
  const [graphicKey, setGraphicKey] = useState(graphic.key);
  const [playing, setPlaying] = useState(true);
  const [playKey, setPlayKey] = useState(1);
  const [busy, setBusy] = useState(false);
  const active = theme.graphics.find((entry) => entry.key === graphicKey) ?? graphic;
  const match = defaultMatchForTheme(theme.id, matches);
  const view = buildMatchView(match);
  const preview = designView(active.key, view as Record<string, unknown>);

  async function duplicate() {
    setBusy(true);
    try {
      const copy = await api.duplicateTheme(theme.id, `${theme.name} copy`);
      toast('Copy created', 'The copy is in your workspace and ready to edit.', 'ok');
      navigate(`/studio/${copy.id}`);
    } catch (err) {
      toast('Could not duplicate', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-950">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-ink-700/80 bg-ink-900 px-2.5">
        <IconButton label="Back to themes" onClick={() => navigate('/themes')}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-paper">{theme.name}</p>
          <p className="truncate text-[10px] text-muted">
            {access.source === 'library'
              ? 'Studio library template · read only'
              : `Shared by ${access.ownerName ?? 'the owner'} · view only`}
          </p>
        </div>
        <span className="mx-2 hidden h-4 w-px bg-ink-700 sm:block" />
        <div className="relative hidden sm:block">
          <select
            value={active.key}
            onChange={(e) => setGraphicKey(e.target.value)}
            aria-label="Graphic"
            className="h-7 max-w-[220px] appearance-none rounded-[3px] border border-ink-700 bg-ink-850 pl-2 pr-6 text-[11px] text-paper outline-none focus:border-select/50"
          >
            {theme.graphics.map((entry) => (
              <option key={entry.key} value={entry.key}>{entry.name}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
        </div>
        <div className="ml-auto flex items-center gap-1">
          {collaborators.filter((member) => member.id !== viewerId).length > 0 && (
            <div
              className="mr-1 hidden items-center -space-x-1.5 sm:flex"
              title={collaborators
                .filter((member) => member.id !== viewerId)
                .map((member) => member.name)
                .join(', ')}
            >
              {collaborators
                .filter((member) => member.id !== viewerId)
                .slice(0, 4)
                .map((member) => (
                  <span
                    key={member.id}
                    className="grid h-5 w-5 place-items-center rounded-full border border-ink-850 text-[7.5px] font-semibold text-white"
                    style={{ background: member.color }}
                  >
                    {initialsOf(member.name)}
                  </span>
                ))}
            </div>
          )}
          <Badge tone="cyan"><Eye className="h-3 w-3" /> View only</Badge>
          <Button
            size="sm"
            variant="secondary"
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={() => { setPlayKey((k) => k + 1); setPlaying(true); }}
            className="hidden sm:inline-flex"
          >
            Replay
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Share2 className="h-3.5 w-3.5" />}
            onClick={() => void duplicate()}
            loading={busy}
          >
            Duplicate to edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<ExternalLink className="h-3.5 w-3.5" />}
            onClick={() => window.open(`/output/${theme.id}?graphic=${active.key}`, '_blank', 'noopener')}
          >
            Output
          </Button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 md:p-8">
        <div className="pointer-events-none absolute inset-0">
          <BroadcastBackdrop />
        </div>
        <div className="relative w-full max-w-[1480px]">
          <ScaledStage
            graphic={active}
            data={preview}
            playing={playing}
            loop={false}
            mode="preview"
            playKey={playKey}
            onComplete={() => setPlaying(false)}
            palette={theme.palette}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="flex items-center gap-2 rounded-[4px] border border-white/10 bg-black/50 px-3 py-1.5 text-[10px] uppercase tracking-[0.1em] text-white/60">
            <Eye className="h-3 w-3" />
            {active.width} × {active.height}
            <span className="text-white/30">/</span>
            {countLayers(active.elements)} layers
            <span className="text-white/30">/</span>
            Live edits appear automatically
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudioPage() {
  const { themeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const [shareOpen, setShareOpen] = useState(false);
  const [remoteTheme, setRemoteTheme] = useState<Theme | null>(null);
  const [here, setHere] = useState<PresenceMember[]>([]);
  const { data, isLoading, isError, refetch } = useBootstrap();
  const source = findTheme(data, themeId);
  const theme = useEditor((s) => s.theme);
  const activeGraphicKey = useEditor((s) => s.activeGraphicKey);
  const dirty = useEditor((s) => s.dirty);
  const savedAt = useEditor((s) => s.savedAt);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const loadTheme = useEditor((s) => s.loadTheme);
  const setActiveGraphic = useEditor((s) => s.setActiveGraphic);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const markSaved = useEditor((s) => s.markSaved);
  const setZoom = useEditor((s) => s.setZoom);
  const zoom = useEditor((s) => s.zoom);
  const playing = useEditor((s) => s.playing);
  const togglePlaying = useEditor((s) => s.togglePlaying);
  const showGrid = useEditor((s) => s.showGrid);
  const toggleGrid = useEditor((s) => s.toggleGrid);
  const showSafeAreas = useEditor((s) => s.showSafeAreas);
  const toggleSafeAreas = useEditor((s) => s.toggleSafeAreas);
  const clearSelection = useEditor((s) => s.clearSelection);
  const duplicateSelected = useEditor((s) => s.duplicateSelected);
  const deleteSelected = useEditor((s) => s.deleteSelected);
  const copyElements = useEditor((s) => s.copyElements);
  const pasteElements = useEditor((s) => s.pasteElements);
  const copyStyle = useEditor((s) => s.copyStyle);
  const pasteStyle = useEditor((s) => s.pasteStyle);
  const groupSelected = useEditor((s) => s.groupSelected);
  const ungroupSelected = useEditor((s) => s.ungroupSelected);
  const updateElements = useEditor((s) => s.updateElements);
  const nudgeLayer = useEditor((s) => s.nudgeLayer);
  const saveTheme = useEditor((s) => s.saveTheme);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAllGraphics, setShowAllGraphics] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'layers' | 'inspector' | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const savedGraphicsRef = useRef<Record<string, string>>({});
  const selfSaveStamp = useRef<string | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);

  const rememberBaseline = (next: Theme | null) => {
    savedGraphicsRef.current = next
      ? Object.fromEntries(next.graphics.map((g) => [g.key, JSON.stringify(g)]))
      : {};
  };

  useEffect(() => {
    if (!data) return;
    const target = findTheme(data, themeId);
    if (!target) return;
    rememberTheme(target.id);
    const requested = searchParams.get('graphic');
    if (!theme || theme.id !== target.id) {
      loadTheme(target, requested ?? undefined);
    }
    rememberBaseline(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, themeId]);

  useEffect(() => {
    const off = onRealtime('theme:update', (incoming: Theme & { actor?: { id?: string } }) => {
      if (!incoming?.id || !Array.isArray(incoming.graphics)) return;
      const { actor: _actor, ...incomingTheme } = incoming;
      const state = useEditor.getState();
      if (!state.theme || state.theme.id !== incoming.id) return;
      // Our own save already updated the local document; don't reload it and
      // reset the playhead just because the server echoed the change back.
      if (incoming.actor?.id && incoming.actor.id === profile?.id) return;
      if (incoming.updatedAt && selfSaveStamp.current === incoming.updatedAt) return;
      if (incoming.updatedAt && state.savedAt && incoming.updatedAt <= state.savedAt) return;
      if (state.dirty) {
        setRemoteTheme(incomingTheme);
        return;
      }
      useEditor.getState().applyRemoteTheme(incomingTheme);
      rememberBaseline(incomingTheme);
      setRemoteTheme(null);
      qc.setQueryData<BootstrapData>(['bootstrap'], (old) =>
        old ? { ...old, themes: old.themes.map((t) => (t.id === incoming.id ? incomingTheme : t)) } : old,
      );
    });
    return off;
  }, [qc, profile?.id]);

  useEffect(() => {
    if (!theme?.id || !profile?.id) {
      setHere([]);
      return;
    }
    let cancelled = false;
    let dispose = () => {};
    void joinThemePresence(
      theme.id,
      { id: profile.id, name: profile.name, color: profile.color },
      (members) => {
        if (!cancelled) setHere(members);
      },
    ).then((off) => {
      if (cancelled) off();
      else dispose = off;
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, [theme?.id, profile?.id, profile?.name, profile?.color]);

  const graphic = theme?.graphics.find((g) => g.key === activeGraphicKey) ?? theme?.graphics[0];
  const access = theme ? data?.themeAccess?.[theme.id] : undefined;
  const role = access?.role ?? 'owner';
  const readOnly = role === 'viewer';
  const match = theme ? defaultMatchForTheme(theme.id, data?.matches) : undefined;
  const matchView = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const canvasView = useMemo(() => designView(graphic?.key ?? 'scoreboard', matchView as Record<string, unknown>), [graphic?.key, matchView]);

  const saveNow = async (silent = false) => {
    const current = useEditor.getState().theme;
    if (!current) return;
    if (savingRef.current) {
      pendingSaveRef.current = true;
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const snapshot = JSON.stringify(current);
    try {
      const patchGraphics = current.graphics.filter((g) => savedGraphicsRef.current[g.key] !== JSON.stringify(g));
      const removeGraphics = Object.keys(savedGraphicsRef.current).filter((key) => !current.graphics.some((g) => g.key === key));
      const { graphics, ...meta } = current;
      const saved = await api.updateTheme(current.id, {
        ...meta,
        ...(patchGraphics.length ? { patchGraphics } : {}),
        ...(removeGraphics.length ? { removeGraphics } : {}),
      });
      selfSaveStamp.current = saved.updatedAt;
      const after = useEditor.getState().theme;
      if (after && JSON.stringify(after) === snapshot) {
        useEditor.getState().applyRemoteTheme(saved);
        rememberBaseline(saved);
        markSaved(saved.updatedAt);
        qc.setQueryData<BootstrapData>(['bootstrap'], (old) =>
          old ? { ...old, themes: old.themes.map((t) => (t.id === saved.id ? saved : t)) } : old,
        );
        if (!silent) toast('Project saved', `${saved.graphics.length} graphics · v${saved.version}`);
      }
    } catch (err) {
      toast('Save failed', err instanceof Error ? err.message : 'Could not reach the studio API.', 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        void saveNow(true);
      }
    }
  };

  const loadRemoteChanges = () => {
    if (!remoteTheme) return;
    useEditor.getState().applyRemoteTheme(remoteTheme);
    rememberBaseline(remoteTheme);
    setRemoteTheme(null);
    toast('Teammate changes loaded', 'Other graphics updated; your playhead stayed put.', 'ok');
  };

  useEffect(() => {
    if (!dirty || !theme) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void saveNow(true), 1100);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [theme, dirty]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const mod = e.metaKey || e.ctrlKey;
      const isTextField = !!target && (
        target.isContentEditable ||
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' &&
          !(target as HTMLInputElement).dataset.numberField &&
          ['text', 'search', 'url', 'email', 'tel', 'password'].includes((target as HTMLInputElement).type))
      );
      if (mod && e.key.toLowerCase() === 'z') {
        if (isTextField) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        if (isTextField) return;
        e.preventDefault();
        redo();
        return;
      }
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveNow();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else groupSelected();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copyElements();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteElements();
        return;
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copyStyle();
        return;
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteStyle();
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>('[data-layer-name-input]');
        input?.focus();
        input?.select();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === 'Escape') {
        clearSelection();
        setPreview(false);
        return;
      }
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlaying();
        return;
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const ids = useEditor.getState().selectedIds;
        if (!ids.length) return;
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const g = useEditor.getState().theme?.graphics.find((x) => x.key === useEditor.getState().activeGraphicKey);
        if (!g) return;
        ids.forEach((id) => {
          const el = g.elements.find((x) => x.id === id);
          if (el) updateElements([id], { x: el.x + dx, y: el.y + dy });
        });
        return;
      }
      if (e.key === '[') {
        const id = useEditor.getState().selectedIds[0];
        if (id) nudgeLayer(id, -1);
      }
      if (e.key === ']') {
        const id = useEditor.getState().selectedIds[0];
        if (id) nudgeLayer(id, 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (graphic && searchParams.get('graphic') !== graphic.key) {
      const next = new URLSearchParams(searchParams);
      next.set('graphic', graphic.key);
      setSearchParams(next, { replace: true });
    }
  }, [graphic?.key]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-ink-950">
        <div className="flex items-center gap-3 text-[12px] text-muted">
          <span className="h-4 w-4 animate-spin rounded-full border border-muted border-t-transparent" />
          Loading studio document…
        </div>
      </div>
    );
  }

  if (isError || !source) {
    return (
      <div className="flex h-full items-center justify-center bg-ink-950 p-6">
        <div className="max-w-sm rounded-[8px] border border-ink-700 bg-ink-850 p-6 text-center">
          <CloudOff className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-3 text-[14px] text-paper">Studio API is offline</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">Start the server with <code className="text-select">npm run dev</code> or make sure port 8787 is reachable.</p>
          <Button className="mt-4" onClick={() => refetch()}>Retry connection</Button>
        </div>
      </div>
    );
  }

  if (!theme || !graphic) return null;

  if (readOnly) {
    return (
      <ReadOnlyStudio
        theme={theme}
        graphic={graphic}
        access={access ?? { role: 'viewer', source: 'shared' }}
        matches={data?.matches}
        collaborators={here}
        viewerId={profile?.id}
      />
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-950">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-ink-700/80 bg-ink-900 px-2.5">
        <IconButton label="Back to themes" onClick={() => navigate('/themes')}><ArrowLeft className="h-4 w-4" /></IconButton>
        <div className="flex min-w-0 items-center gap-2">
          <div className="relative">
            <select
              value={theme.id}
              onChange={(e) => navigate(`/studio/${e.target.value}?graphic=${graphic.key}`)}
              className="h-6 max-w-[190px] appearance-none rounded-[3px] border border-transparent bg-transparent pl-1 pr-5 text-[12px] font-medium text-paper outline-none hover:border-ink-700 focus:border-select/50"
            >
              {(data?.themes ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
          </div>
          <span className="text-muted">/</span>
          <div className="relative">
            <select
              value={graphic.key}
              onChange={(e) => setActiveGraphic(e.target.value)}
              className="h-6 max-w-[190px] appearance-none rounded-[3px] border border-transparent bg-transparent pl-1 pr-5 text-[11.5px] text-muted outline-none hover:border-ink-700 focus:border-select/50"
            >
              {theme.graphics.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
          </div>
        </div>
        <div className="ml-2 flex items-center gap-0.5 border-l border-ink-700 pl-2">
          <IconButton label="Undo (Ctrl Z)" onClick={undo} disabled={!past}><Undo2 className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Redo (Ctrl Shift Z)" onClick={redo} disabled={!future}><Redo2 className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Layers panel" className="min-[1120px]:hidden" onClick={() => setMobilePanel(mobilePanel === 'layers' ? null : 'layers')}><PanelLeft className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Inspector panel" className="min-[1320px]:hidden" onClick={() => setMobilePanel(mobilePanel === 'inspector' ? null : 'inspector')}><PanelRight className="h-3.5 w-3.5" /></IconButton>
        </div>
          <div className={cn('hidden items-center gap-2.5 text-[12px] text-muted md:flex')}>
          <span className={cn('flex items-center gap-1', dirty ? 'text-[#b45309]' : 'text-muted')}>
            <Cloud className="h-3 w-3" />
            {saving ? 'Saving…' : dirty ? 'Unsaved' : savedAt ? `Saved ${relativeTime(savedAt)}` : 'Synced'}
          </span>
        </div>
        {access && access.source !== 'owned' && (
          <Badge tone="cyan">{access.source === 'library' ? 'Library · view only' : `Shared · ${role}`}</Badge>
        )}
        {here.filter((member) => member.id !== profile?.id).length > 0 && (
          <div
            className="hidden items-center -space-x-1.5 sm:flex"
            title={here
              .filter((member) => member.id !== profile?.id)
              .map((member) => member.name)
              .join(', ')}
          >
            {here
              .filter((member) => member.id !== profile?.id)
              .slice(0, 4)
              .map((member) => (
                <span
                  key={member.id}
                  className="grid h-5 w-5 place-items-center rounded-full border border-ink-850 text-[7.5px] font-semibold text-white"
                  style={{ background: member.color }}
                >
                  {initialsOf(member.name)}
                </span>
              ))}
            {here.filter((member) => member.id !== profile?.id).length > 4 && (
              <span className="grid h-5 w-5 place-items-center rounded-full border border-ink-850 bg-ink-800 text-[7.5px] font-semibold text-paper">
                +{here.filter((member) => member.id !== profile?.id).length - 4}
              </span>
            )}
          </div>
        )}
        {remoteTheme && (
          <button
            type="button"
            onClick={loadRemoteChanges}
            className="flex h-6 items-center gap-1 rounded-[3px] border border-accent/40 bg-accent/10 px-2 text-[10.5px] font-medium text-[#a8361f] transition-colors hover:bg-accent/15"
            title="A teammate saved while you had unsaved edits. Load their version to catch up."
          >
            <RefreshCw className="h-3 w-3" /> Teammate changes · Load
          </button>
        )}

        <div className="ml-auto flex items-center gap-1">
          <div className="hidden items-center gap-0.5 rounded-[4px] border border-ink-700 bg-ink-850 px-0.5 min-[1320px]:flex">
            <IconButton label="Zoom out" size="xs" onClick={() => setZoom(zoom - 0.05)}><ZoomOut className="h-3 w-3" /></IconButton>
            <span className="w-9 text-center text-[12px] tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
            <IconButton label="Zoom in" size="xs" onClick={() => setZoom(zoom + 0.05)}><ZoomIn className="h-3 w-3" /></IconButton>
          </div>
          <div className="hidden items-center gap-0.5 min-[1320px]:flex">
            <IconButton label="Toggle grid" active={showGrid} onClick={toggleGrid}><Grid3x3 className="h-3.5 w-3.5" /></IconButton>
            <IconButton label="Toggle safe areas" active={showSafeAreas} onClick={toggleSafeAreas}><Scan className="h-3.5 w-3.5" /></IconButton>
          </div>
          <IconButton label={playing ? 'Pause motion (K)' : 'Play motion (K)'} onClick={togglePlaying}>
            {playing ? <Pause className="h-3.5 w-3.5 text-live" /> : <Play className="h-3.5 w-3.5" />}
          </IconButton>
          <div className="mx-1 hidden h-4 w-px bg-ink-700 min-[1120px]:block" />
          {role === 'owner' && (
            <Button
              size="sm"
              variant="outline"
              icon={<Share2 className="h-3.5 w-3.5" />}
              onClick={() => setShareOpen(true)}
              className="hidden sm:inline-flex"
            >
              Share
            </Button>
          )}
          <Button size="sm" variant="secondary" icon={<Save className="h-3.5 w-3.5" />} onClick={() => void saveNow()} loading={saving} className="hidden sm:inline-flex">Save</Button>
          <Button size="sm" variant="outline" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setPreview(true)}>Preview</Button>
          <Button size="sm" variant="primary" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => navigate(`/packages?theme=${theme.id}`)}>Package</Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className={cn('z-30 shrink-0', mobilePanel === 'layers' ? 'absolute inset-y-0 left-0 flex shadow-[20px_0_50px_rgba(20,24,33,0.16)]' : 'hidden min-[1120px]:flex')}>
          <LeftDock theme={theme} graphicKey={graphic.key} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-7 shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap border-b border-ink-700/60 bg-ink-900/70 px-3 text-[12px] uppercase tracking-[0.09em] text-muted">
            <span className="text-paper/70">{graphic.width} × {graphic.height}</span>
            <span>/</span>
            <span>{countLayers(graphic.elements)} layers</span>
            <span className="hidden sm:inline">/</span>
            <span className="hidden sm:inline">{graphic.animations.length} motion tracks</span>
            <span className="hidden md:inline">/</span>
            <span className="hidden text-select/70 md:inline">Live data bound</span>
            <div className="ml-auto hidden items-center gap-2 min-[1320px]:flex">
              <Badge tone="live"><span className="h-1 w-1 rounded-full bg-live" /> Live preview bus</Badge>
              <span>Autosave on</span>
            </div>
          </div>
          <EditorCanvas graphic={graphic} theme={theme} data={canvasView} />
          <Timeline graphic={graphic} />
        </div>
        <div className={cn('z-30 shrink-0', mobilePanel === 'inspector' ? 'absolute inset-y-0 right-0 flex shadow-[-20px_0_50px_rgba(20,24,33,0.16)]' : 'hidden min-[1320px]:flex')}>
          <Inspector theme={theme} graphicKey={graphic.key} />
        </div>
        {mobilePanel && (
          <button
            aria-label="Close panel"
            onClick={() => setMobilePanel(null)}
            className="absolute inset-0 z-20 bg-black/45 min-[1320px]:hidden"
          />
        )}
      </div>

      <PreviewOverlay open={preview} onClose={() => setPreview(false)} />
      {role === 'owner' && (
        <ShareThemeDialog theme={theme} open={shareOpen} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}
