import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject, ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Cpu,
  Download,
  ExternalLink,
  FileJson,
  ImagePlus,
  Images,
  Layers,
  Loader2,
  Maximize2,
  Package,
  Palette,
  PenTool,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EntityPalette,
  Graphic,
  GraphicKey,
  ReconstructionCheck,
  ReconstructionOptions,
  ReconstructionSession,
  ReferenceAnalysis,
  ReferenceImageRecord,
  ReferenceKind,
  Theme,
  VisionInsight,
} from '@/domain/types';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from '@/domain/types';
import { buildMatchView } from '@/domain/match';
import { STARTER_MATCHES } from '@/domain/match';
import { defaultOptionsFromAnalyses, applyVisionInsight, buildThemeFromAnalyses, FONT_PAIRINGS, fontPairingLabel, geometryFromAnalysis, isGraphicKind, normalizeHex, pickPrimaryAnalysis, repairReconstructionTheme } from '@/domain/reconstruction';
import { analyzeReference, cropReferenceToCanvas, guessKindFromFilename, kindLabel, prepareReference } from '@/domain/reconstructionClient';
import { generateGraphicMotion, motionSummary } from '@/domain/motion';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { buildThemePackage, type ExportResult } from '@/lib/packageIO';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { Badge, Button, ColorField, Field, Input, NumberField, Progress, Select, Slider, Switch, Textarea, toast } from '@/components/ui';
import { ComparisonViewer, type ComparisonMode } from '@/components/generator/ComparisonViewer';
import { GENERATOR_STEPS, WorkflowStepper, type GeneratorStep } from '@/components/generator/WorkflowStepper';
import { cn, downloadBlob, relativeTime } from '@/lib/utils';

type ProviderInfo = {
  available: Array<'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode'>;
  preferred: 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode' | 'none';
  mode: 'ai' | 'local';
  detail: string;
  freeOptions?: Array<{ id: 'ollama' | 'gemini'; label: string; detail: string }>;
};

function providerName(id: ProviderInfo['preferred'] | string): string {
  if (id === 'openai') return 'OpenAI';
  if (id === 'anthropic') return 'Anthropic';
  if (id === 'gemini') return 'Google Gemini';
  if (id === 'ollama') return 'Ollama local';
  if (id === 'opencode') return 'OpenCode Go';
  return 'local analysis';
}

const PALETTE_ROLES: Array<{ key: keyof EntityPalette; label: string; hint: string }> = [
  { key: 'bg', label: 'Background', hint: 'Canvas and deep panel' },
  { key: 'bgAlt', label: 'Panel', hint: 'Raised element fill' },
  { key: 'ink', label: 'Ink', hint: 'Primary type' },
  { key: 'muted', label: 'Muted', hint: 'Metadata type' },
  { key: 'accent', label: 'Accent', hint: 'Primary signal colour' },
  { key: 'accent2', label: 'Secondary', hint: 'Counterpoint and detail' },
  { key: 'line', label: 'Line', hint: 'Dividers and borders' },
  { key: 'glow', label: 'Glow', hint: 'Light spill and focus' },
];

const LAST_SESSION_KEY = 'cms:generator:last-session';

export function ImageToThemePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();

  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [useAI, setUseAI] = useState(true);
  const [sessions, setSessions] = useState<ReconstructionSession[]>([]);
  const [session, setSession] = useState<ReconstructionSession | null>(null);
  const sessionRef = useRef<ReconstructionSession | null>(null);
  const freshSessionRef = useRef(true);

  const [references, setReferences] = useState<ReferenceImageRecord[]>([]);
  const [analyses, setAnalyses] = useState<ReferenceAnalysis[]>([]);
  const [options, setOptions] = useState<ReconstructionOptions | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [themeId, setThemeId] = useState<string | undefined>();
  const [validation, setValidation] = useState<ExportResult['validation'] | null>(null);
  const [packageResult, setPackageResult] = useState<ExportResult | null>(null);
  const [exported, setExported] = useState(false);

  const [step, setStep] = useState<GeneratorStep>(1);
  const [maxStep, setMaxStep] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<{
    current: number;
    total: number;
    label: string;
    detail: string;
    phase?: 'prepare' | 'pixels' | 'provider' | 'plan' | 'render';
  }>({ current: 0, total: 0, label: '', detail: '' });
  const [dragging, setDragging] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<ComparisonMode>('side');
  const [motionPlaying, setMotionPlaying] = useState(false);
  const [motionPlayKey, setMotionPlayKey] = useState(0);
  const [showAllLayers, setShowAllLayers] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const replaceRef = useRef<HTMLInputElement | null>(null);
  const autoValidatedRef = useRef<string | null>(null);

  const primaryAnalysis = useMemo(() => pickPrimaryAnalysis(analyses), [analyses]);
  const primaryReference = useMemo(
    () => references.find((reference) => reference.id === primaryAnalysis?.referenceId),
    [references, primaryAnalysis?.referenceId],
  );
  const fallbackOptions = useMemo(
    () => (analyses.length ? defaultOptionsFromAnalyses(references, analyses, options ?? undefined) : null),
    [references, analyses, options],
  );
  const effectiveOptions = options ?? fallbackOptions;

  const previewTheme = useMemo(() => {
    if (!effectiveOptions || !analyses.length) return null;
    try {
      return buildThemeFromAnalyses(references, analyses, effectiveOptions);
    } catch {
      return null;
    }
  }, [references, analyses, effectiveOptions]);

  const activeTheme = theme ?? previewTheme;
  const primaryGraphic = useMemo(() => {
    if (!activeTheme) return undefined;
    const kind = primaryAnalysis?.kind;
    if (!kind || !isGraphicKind(kind)) return undefined;
    return activeTheme.graphics.find((graphic) => graphic.key === kind);
  }, [activeTheme, primaryAnalysis?.kind]);

  const baseMatch = data?.matches[0] ?? STARTER_MATCHES[0];
  const previewMatch = useMemo(
    () => ({
      ...structuredClone(baseMatch),
      id: `match-${activeTheme?.id ?? 'reconstruction-preview'}`,
      themeId: activeTheme?.id ?? baseMatch.themeId,
      updatedAt: new Date().toISOString(),
    }),
    [baseMatch, activeTheme?.id],
  );
  const view = useMemo(() => buildMatchView(previewMatch) as Record<string, unknown>, [previewMatch]);

  const referenceKinds = useMemo(
    () => new Set(analyses.filter((analysis) => isGraphicKind(analysis.kind)).map((analysis) => analysis.kind as GraphicKey)),
    [analyses],
  );

  const motionTotals = useMemo(() => {
    if (!activeTheme) return { tracks: 0, frames: 0, out: 0 };
    return activeTheme.graphics.reduce(
      (totals, graphic) => {
        const summary = motionSummary(graphic);
        return { tracks: totals.tracks + summary.tracks, frames: totals.frames + summary.frames, out: totals.out + (summary.hasOut ? 1 : 0) };
      },
      { tracks: 0, frames: 0, out: 0 },
    );
  }, [activeTheme]);

  const setActiveSession = useCallback((next: ReconstructionSession | null) => {
    sessionRef.current = next;
    setSession(next);
    if (next) {
      freshSessionRef.current = false;
      localStorage.setItem(LAST_SESSION_KEY, next.id);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const list = await api.reconstructions();
      setSessions(list);
    } catch {
      /* Provider offline is handled by the shell. */
    }
  }, []);

  const applySession = useCallback((entry: ReconstructionSession) => {
    setActiveSession(entry);
    setReferences(entry.references ?? []);
    setAnalyses(entry.analyses ?? []);
    setOptions(entry.options ?? (entry.analyses?.length ? defaultOptionsFromAnalyses(entry.references ?? [], entry.analyses) : null));
    setTheme(entry.theme ?? null);
    setThemeId(entry.themeId ?? entry.theme?.id);
    setValidation(null);
    setPackageResult(null);
    setExported(false);
    const liveThemeId = entry.themeId ?? entry.theme?.id;
    if (liveThemeId) {
      // Do not auto-validate a stale session snapshot while the live theme is
      // being fetched from the studio database.
      autoValidatedRef.current = liveThemeId;
      api
        .theme(liveThemeId)
        .then((live) => {
          setTheme(live);
          setThemeId(live.id);
          setValidation(null);
          setPackageResult(null);
          autoValidatedRef.current = null;
        })
        .catch(() => {
          autoValidatedRef.current = null;
          /* The saved session snapshot remains usable if the theme was removed. */
        });
    } else {
      autoValidatedRef.current = null;
    }
    const nextStep = Math.max(1, Math.min(8, entry.step ?? 1)) as GeneratorStep;
    setStep(nextStep);
    setMaxStep(entry.theme ? 8 : entry.analyses?.length ? 3 : entry.references?.length ? 2 : 1);
    setCompareMode('side');
  }, [setActiveSession]);

  useEffect(() => {
    api.reconstructionProviders().then(setProvider).catch(() => setProvider(null));
    void refreshSessions();
    const requested = searchParams.get('session') ?? localStorage.getItem(LAST_SESSION_KEY);
    if (requested) {
      api
        .reconstruction(requested)
        .then(applySession)
        .catch(() => localStorage.removeItem(LAST_SESSION_KEY));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (analyses.length && !options) setOptions(defaultOptionsFromAnalyses(references, analyses));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analyses.length]);

  useEffect(() => {
    if (!primaryReference || primaryAnalysis?.kind !== 'scoreboard' || options?.reconstructionMode !== 'exact-ticker') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void cropReferenceToCanvas(primaryReference, options.geometry, options.canvasWidth, options.canvasHeight)
        .then((crop) => {
          if (!cancelled) {
            setOptions((previous) => (previous ? { ...previous, exactImage: crop.dataUrl, exactAspect: crop.aspect } : previous));
          }
        })
        .catch((error) => {
          if (!cancelled) toast('Could not crop exact ticker', error instanceof Error ? error.message : 'Unknown crop error', 'error');
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryReference?.id, primaryAnalysis?.kind, options?.reconstructionMode, options?.geometry.x, options?.geometry.y, options?.geometry.w, options?.geometry.h, options?.canvasWidth, options?.canvasHeight]);

  useEffect(() => {
    if (!effectiveOptions) return;
    if (step > maxStep) setStep(Math.min(step, maxStep) as GeneratorStep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxStep]);

  const persistSession = useCallback(
    async (patch: Partial<ReconstructionSession>) => {
      const current = sessionRef.current;
      const nextReferences = patch.references ?? references;
      if (!nextReferences.length) return current;
      const nextName = patch.name ?? current?.name ?? `Reference · ${nextReferences[0]?.name ?? 'Broadcast'}`;
      const fresh = !current && freshSessionRef.current;
      const payload: Partial<ReconstructionSession> = {
        name: nextName,
        status: patch.status ?? current?.status ?? 'draft',
        step: patch.step ?? step,
        references: nextReferences,
        analyses: patch.analyses ?? analyses,
        options: fresh ? patch.options : (patch.options ?? options ?? current?.options ?? undefined),
        themeId: fresh ? undefined : (patch.themeId ?? themeId),
        theme: fresh ? undefined : (patch.theme ?? theme ?? current?.theme),
        packageSummary: fresh ? undefined : (patch.packageSummary ?? current?.packageSummary),
        error: patch.error ?? current?.error,
      };
      try {
        const saved = current
          ? await api.updateReconstruction(current.id, payload)
          : await api.createReconstruction(payload);
        setActiveSession(saved);
        setSessions((previous) => [saved, ...previous.filter((entry) => entry.id !== saved.id)].slice(0, 12));
        return saved;
      } catch (error) {
        toast('Could not preserve session', error instanceof Error ? error.message : 'The reconstruction remains in this tab.', 'error');
        return current;
      }
    },
    [references, analyses, options, themeId, theme, step, setActiveSession],
  );

  const resetIncompleteHistory = useCallback(() => {
    if (sessionRef.current && (analyses.length || theme)) {
      sessionRef.current = null;
      freshSessionRef.current = true;
      setSession(null);
      localStorage.removeItem(LAST_SESSION_KEY);
    }
  }, [analyses.length, theme]);

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const remaining = 8 - references.length;
      if (remaining <= 0) {
        toast('Reference limit reached', 'A study supports up to eight images. Remove one to add another.', 'error');
        return;
      }
      if (list.length > remaining) toast('Some files skipped', `Only ${remaining} more reference${remaining === 1 ? '' : 's'} can be added.`, 'default');
      setUploading(true);
      resetIncompleteHistory();
      const next = [...references];
      try {
        for (const file of list.slice(0, remaining)) {
          // Never silently assume the first reference is a scoreboard. A generic
          // filename stays style-only until the operator assigns the real
          // graphic type, so the reconstruction cannot show the wrong layout.
          const guessed = guessKindFromFilename(file.name);
          const reference = await prepareReference(file, guessed);
          next.push(reference);
          setReferences([...next]);
        }
        setAnalyses([]);
        setOptions(null);
        setTheme(null);
        setThemeId(undefined);
        setValidation(null);
        setPackageResult(null);
        setExported(false);
        setStep(1);
        setMaxStep(2);
        await persistSession({ references: next, analyses: [], status: 'draft', step: 1, theme: undefined, themeId: undefined, packageSummary: undefined });
        toast('References ready', `${next.length} image${next.length === 1 ? '' : 's'} prepared. Assign a graphic type to each, then analyse.`, 'ok');
      } catch (error) {
        toast('Could not read reference', error instanceof Error ? error.message : 'Unknown image error', 'error');
      } finally {
        setUploading(false);
      }
    },
    [references, persistSession, resetIncompleteHistory],
  );

  const replaceReference = useCallback(
    async (targetId: string, file: File) => {
      const target = references.find((reference) => reference.id === targetId);
      if (!target) return;
      setUploading(true);
      try {
        const reference = await prepareReference(file, target.kind);
        const next = references.map((entry) => (entry.id === targetId ? reference : entry));
        setReferences(next);
        setAnalyses((previous) => previous.filter((analysis) => analysis.referenceId !== targetId));
        setTheme(null);
        setThemeId(undefined);
        setValidation(null);
        setPackageResult(null);
        setStep(1);
        setMaxStep(2);
        await persistSession({ references: next, analyses: [], theme: undefined, themeId: undefined, status: 'draft', step: 1 });
        toast('Reference replaced', reference.name, 'ok');
      } catch (error) {
        toast('Replace failed', error instanceof Error ? error.message : 'Unknown image error', 'error');
      } finally {
        setUploading(false);
      }
    },
    [references, persistSession],
  );

  const removeReference = useCallback(
    async (id: string) => {
      resetIncompleteHistory();
      const next = references.filter((reference) => reference.id !== id);
      const nextAnalyses = analyses.filter((analysis) => analysis.referenceId !== id);
      setReferences(next);
      setAnalyses(nextAnalyses);
      if (!next.length) {
        setOptions(null);
        setTheme(null);
        setThemeId(undefined);
        setValidation(null);
        setPackageResult(null);
        setStep(1);
        setMaxStep(1);
        if (sessionRef.current) await api.deleteReconstruction(sessionRef.current.id).catch(() => undefined);
        setActiveSession(null);
        localStorage.removeItem(LAST_SESSION_KEY);
        void refreshSessions();
        return;
      }
      setTheme(null);
      setValidation(null);
      setPackageResult(null);
      setStep(1);
      setMaxStep(2);
      await persistSession({ references: next, analyses: nextAnalyses, theme: undefined, themeId: undefined, status: 'draft', step: 1 });
      toast('Reference removed', 'Analyse again to rebuild the plan.', 'default');
    },
    [references, analyses, persistSession, setActiveSession, refreshSessions, resetIncompleteHistory],
  );

  const changeKind = useCallback(
    async (id: string, kind: ReferenceKind) => {
      const current = references.find((reference) => reference.id === id);
      if (!current) return;
      const nextReferences = references.map((reference) => (reference.id === id ? { ...reference, kind } : reference));
      const existing = analyses.find((analysis) => analysis.referenceId === id);
      setReferences(nextReferences);
      if (!existing) {
        setTheme(null);
        setThemeId(undefined);
        setValidation(null);
        setPackageResult(null);
        setStep(1);
        setMaxStep(2);
        await persistSession({ references: nextReferences, theme: undefined, themeId: undefined, status: 'draft', step: 1 });
        return;
      }
      resetIncompleteHistory();
      setBusy('Re-detecting the reference layout');
      setTheme(null);
      setThemeId(undefined);
      setValidation(null);
      setPackageResult(null);
      setExported(false);
      try {
        const nextReference = { ...current, kind };
        const analysis = await analyzeReference(nextReference);
        const nextAnalyses = analyses.map((entry) => (entry.referenceId === id ? analysis : entry));
        const nextPrimary = pickPrimaryAnalysis(nextAnalyses);
        const wasPrimary = primaryAnalysis?.referenceId === id;
        const baseOptions = options ?? defaultOptionsFromAnalyses(nextReferences, nextAnalyses);
        const exactMode = nextPrimary?.kind === 'scoreboard' ? (baseOptions.reconstructionMode ?? 'vector') : 'vector';
        const nextOptions = {
          ...baseOptions,
          ...(wasPrimary && nextPrimary ? { geometry: geometryFromAnalysis(nextPrimary) } : {}),
          reconstructionMode: exactMode as ReconstructionOptions['reconstructionMode'],
          ...(exactMode === 'vector' ? { exactImage: undefined, exactAspect: undefined } : {}),
        };
        setAnalyses(nextAnalyses);
        setOptions(nextOptions);
        setStep(3);
        setMaxStep(3);
        await persistSession({ references: nextReferences, analyses: nextAnalyses, options: nextOptions, status: 'analyzed', step: 3, theme: undefined, themeId: undefined });
        toast('Graphic type updated', `${kind === 'unknown' ? 'Style reference' : kindLabel(kind)} · ${analysis.regions.length} layers detected.`, 'ok');
      } catch (error) {
        toast('Could not rebuild this reference', error instanceof Error ? error.message : 'Unknown analysis error', 'error');
        setAnalyses(analyses.filter((analysis) => analysis.referenceId !== id));
        setStep(1);
        setMaxStep(2);
      } finally {
        setBusy(null);
      }
    },
    [references, analyses, options, primaryAnalysis?.referenceId, persistSession, resetIncompleteHistory],
  );

  const runAnalysis = useCallback(async () => {
    if (!references.length) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setAnalyzing(true);
    setStep(2);
    setMaxStep(2);
    const next: ReferenceAnalysis[] = [];
    const warnings: string[] = [];
    try {
      for (let index = 0; index < references.length; index += 1) {
        if (controller.signal.aborted) throw new Error('Analysis cancelled.');
        const reference = references[index];
        setAnalysisProgress({
          current: index,
          total: references.length,
          label: index === 0 ? `Preparing ${reference.name}` : `Analysing ${reference.name}`,
          detail: 'Reading the reference dimensions and layout energy.',
          phase: 'pixels',
        });
        let analysis = await analyzeReference(reference, controller.signal);
        if (provider?.mode === 'ai' && useAI) {
          setAnalysisProgress((previous) => ({
            ...previous,
            detail: `Waiting for ${providerName(provider.preferred)} to return the palette, regions and layer plan. This can take 20–60 seconds.`,
            phase: 'provider',
          }));
          try {
            const result = await api.analyzeReference({ reference, palette: analysis.palette });
            if (result.warning) warnings.push(result.warning);
            if (result.insight) {
              setAnalysisProgress((previous) => ({ ...previous, label: 'Validating the vision plan', detail: 'Normalising colours, typography, regions and confidence.', phase: 'plan' }));
              analysis = applyVisionInsight(analysis, result.insight as VisionInsight);
            }
          } catch (error) {
            warnings.push(error instanceof Error ? error.message : 'Vision provider failed. Local analysis kept.');
          }
        }
        next.push(analysis);
        setAnalyses([...next]);
        setAnalysisProgress({ current: index + 1, total: references.length, label: reference.name, detail: 'Structured plan ready.', phase: 'render' });
      }
      const nextOptions = defaultOptionsFromAnalyses(references, next, options ?? undefined);
      setAnalysisProgress({ current: references.length, total: references.length, label: 'Building preview', detail: 'Generating the editable layers and motion.', phase: 'render' });
      setAnalyses(next);
      setOptions(nextOptions);
      setStep(3);
      setMaxStep(3);
      await persistSession({ name: nextOptions.themeName, analyses: next, options: nextOptions, status: 'analyzed', step: 3 });
      if (warnings.length) toast('Analysis finished with notes', warnings[0], 'default');
      else toast('Reference plan ready', `${next.length} image${next.length === 1 ? '' : 's'} analysed. Review the palette and layer plan.`, 'ok');
    } catch (error) {
      if (controller.signal.aborted) toast('Analysis cancelled', 'Your uploaded references are preserved.', 'default');
      else toast('Analysis failed', error instanceof Error ? error.message : 'Unknown analysis error', 'error');
      setStep(1);
      setMaxStep(references.length ? 2 : 1);
    } finally {
      setAnalyzing(false);
      abortRef.current = null;
    }
  }, [references, provider, useAI, options, persistSession]);

  const patchOptions = useCallback((patch: Partial<ReconstructionOptions>) => {
    setOptions((previous) => (previous ? { ...previous, ...patch } : previous));
  }, []);

  const patchPalette = useCallback((role: keyof EntityPalette, value: string) => {
    setOptions((previous) => (previous ? { ...previous, palette: { ...previous.palette, [role]: value } } : previous));
  }, []);

  const patchGeometry = useCallback((role: 'x' | 'y' | 'w' | 'h' | 'radius', value: number) => {
    setOptions((previous) => (previous ? { ...previous, geometry: { ...previous.geometry, [role]: value } } : previous));
  }, []);

  const acceptReconstruction = useCallback(async () => {
    if (!effectiveOptions || !analyses.length) return;
    setBusy('Building the complete 19-graphic theme');
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      let finalOptions = effectiveOptions;
      if (primaryAnalysis?.kind === 'scoreboard' && finalOptions.reconstructionMode === 'exact-ticker' && !finalOptions.exactImage && primaryReference) {
        setBusy('Preparing the exact ticker crop');
        const crop = await cropReferenceToCanvas(primaryReference, finalOptions.geometry, finalOptions.canvasWidth, finalOptions.canvasHeight);
        finalOptions = { ...finalOptions, exactImage: crop.dataUrl, exactAspect: crop.aspect };
        setOptions(finalOptions);
      }
      const built = repairReconstructionTheme(buildThemeFromAnalyses(references, analyses, finalOptions));
      setBusy('Saving editable theme to the studio');
      const saved = themeId ? await api.updateTheme(themeId, built) : await api.createTheme(built);
      setTheme(saved);
      setThemeId(saved.id);
      setValidation(null);
      setPackageResult(null);
      setExported(false);
      setBusy('Saving reconstruction session');
      await persistSession({ theme: saved, themeId: saved.id, options: finalOptions, status: 'generated', step: 4 });
      await invalidate();
      setMaxStep(8);
      setStep(4);
      toast('Complete theme generated', `${saved.graphics.length} graphics · ${saved.graphics.reduce((n, graphic) => n + graphic.elements.length, 0)} editable layers.`, 'ok');
    } catch (error) {
      toast('Could not generate theme', error instanceof Error ? error.message : 'Unknown generation error', 'error');
    } finally {
      setBusy(null);
    }
  }, [effectiveOptions, analyses, references, themeId, persistSession, invalidate]);

  const rebuildMotion = useCallback(async () => {
    if (!theme) return;
    setBusy('Rebuilding editable motion tracks');
    try {
      const next: Theme = {
        ...structuredClone(theme),
        graphics: theme.graphics.map((graphic) => (referenceKinds.has(graphic.key as GraphicKey) ? generateGraphicMotion(graphic) : graphic)),
      };
      const saved = await api.updateTheme(theme.id, next);
      setTheme(saved);
      setValidation(null);
      setPackageResult(null);
      setExported(false);
      autoValidatedRef.current = null;
      await persistSession({ theme: saved, themeId: saved.id, status: 'generated', step: 5 });
      setMotionPlayKey((key) => key + 1);
      toast('Motion regenerated', 'Reconstructed graphics now have fresh one-shot entrances and exits. Built-in graphics keep their authored choreography.', 'ok');
    } catch (error) {
      toast('Motion rebuild failed', error instanceof Error ? error.message : 'Unknown error', 'error');
    } finally {
      setBusy(null);
    }
  }, [theme, referenceKinds, persistSession]);

  const runValidation = useCallback(async (): Promise<ExportResult | null> => {
    if (!theme) return null;
    setBusy('Inspecting the complete package archive');
    try {
      const result = await buildThemePackage(theme, previewMatch);
      setPackageResult(result);
      setValidation(result.validation);
      const checks: ReconstructionCheck[] = (result.validation.checks ?? []).map((check) => ({ ...check }));
      const summary = {
        ok: result.validation.ok,
        filename: result.filename,
        size: result.size,
        errorCount: result.validation.errors.length,
        warningCount: result.validation.warnings.length,
        checks,
      };
      await persistSession({
        packageSummary: summary,
        status: result.validation.ok ? 'validated' : 'generated',
        step: result.validation.ok ? 7 : 6,
      });
      setMaxStep(8);
      setStep(6);
      if (result.validation.ok) {
        toast('Package valid', `${result.filename} · ${result.validation.checks?.filter((check) => check.ok).length ?? 0} checks passed.`, 'ok');
      } else {
        toast('Package needs attention', result.validation.errors[0]?.message ?? 'Review the validation report.', 'error');
      }
      return result;
    } catch (error) {
      toast('Validation failed', error instanceof Error ? error.message : 'Unknown validation error', 'error');
      return null;
    } finally {
      setBusy(null);
    }
  }, [theme, previewMatch, persistSession]);

  useEffect(() => {
    if (step !== 6 || !theme || validation || busy || autoValidatedRef.current === theme.id) return;
    autoValidatedRef.current = theme.id;
    void runValidation();
    // Package generation is automatic when the validated-package step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, theme?.id, validation, busy]);

  const repairAndValidate = useCallback(async () => {
    if (!theme) return;
    setBusy('Repairing missing components and motion');
    try {
      const repaired = repairReconstructionTheme(structuredClone(theme));
      const saved = await api.updateTheme(theme.id, repaired);
      setTheme(saved);
      setBusy(null);
      await runValidation();
    } catch (error) {
      toast('Repair failed', error instanceof Error ? error.message : 'Unknown error', 'error');
      setBusy(null);
    }
  }, [theme, runValidation]);

  const exportPackage = useCallback(async () => {
    if (!theme) return;
    setBusy('Writing the package archive');
    try {
      const result = packageResult ?? (await buildThemePackage(theme, previewMatch));
      setPackageResult(result);
      setValidation(result.validation);
      setExported(true);
      setStep(8);
      setMaxStep(8);
      downloadBlob(result.blob, result.filename);
      const summary = {
        ok: result.validation.ok,
        filename: result.filename,
        size: result.size,
        errorCount: result.validation.errors.length,
        warningCount: result.validation.warnings.length,
        checks: (result.validation.checks ?? []).map((check) => ({ ...check })),
      };
      try {
        await api.createExport({
          themeId: result.validation.manifest?.id ?? theme.id,
          themeName: theme.name,
          version: theme.version,
          filename: result.filename,
          size: `${(result.size / 1024 / 1024).toFixed(2)} MB`,
        });
        await persistSession({ status: 'exported', step: 8, packageSummary: summary });
        await invalidate();
      } catch {
        /* The ZIP is already downloaded; audit history is not a blocker. */
      }
      toast(
        result.validation.ok ? 'Package exported' : 'Package exported with validation notes',
        `${result.filename} · ${(result.size / 1024 / 1024).toFixed(2)} MB`,
        result.validation.ok ? 'ok' : 'default',
      );
    } catch (error) {
      toast('Could not build package', error instanceof Error ? error.message : 'Unknown export error', 'error');
    } finally {
      setBusy(null);
    }
  }, [theme, packageResult, previewMatch, persistSession, invalidate]);

  const goStep = useCallback(
    (next: GeneratorStep) => {
      if (next > maxStep) return;
      setStep(next);
      if (sessionRef.current) void persistSession({ step: next });
    },
    [maxStep, persistSession],
  );

  const startNew = useCallback(() => {
    if ((references.length || theme) && !window.confirm('Start a new image-to-theme study? The current session stays in history.')) return;
    abortRef.current?.abort();
    setActiveSession(null);
    freshSessionRef.current = true;
    localStorage.removeItem(LAST_SESSION_KEY);
    setReferences([]);
    setAnalyses([]);
    setOptions(null);
    setTheme(null);
    setThemeId(undefined);
    setValidation(null);
    setPackageResult(null);
    setExported(false);
    setStep(1);
    setMaxStep(1);
    setCompareMode('side');
    void refreshSessions();
  }, [references.length, theme, setActiveSession, refreshSessions]);

  const openStudio = useCallback(
    (key?: string) => {
      if (!theme) return;
      navigate(`/studio/${theme.id}${key ? `?graphic=${key}` : ''}`);
    },
    [theme, navigate],
  );

  const packageChecks: ReconstructionCheck[] = useMemo(
    () => (validation?.checks ?? []).map((check) => ({ ...check })),
    [validation],
  );

  const stepTitle = GENERATOR_STEPS.find((entry) => entry.id === step);
  const providerLabel = provider?.mode === 'ai' ? `AI vision · ${providerName(provider.preferred)}` : 'Local pixel analysis';
  const canReview = analyses.length > 0;
  const primaryKind = primaryAnalysis && isGraphicKind(primaryAnalysis.kind) ? primaryAnalysis.kind : undefined;

  return (
    <div className="mx-auto w-full max-w-[1640px] p-4 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-select/25 bg-select/10 text-select">
              <ScanLine className="h-4 w-4" />
            </span>
            <div>
              <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Image to Theme</h1>
              <p className="mt-1 text-[11.5px] text-muted">Upload broadcast references, reconstruct them as editable layers, and generate a complete validated theme package.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={provider?.mode === 'ai' ? 'cyan' : 'neutral'}>
            <Cpu className="h-2.5 w-2.5" />
            {providerLabel}
          </Badge>
          {theme && <Button size="sm" variant="outline" icon={<PenTool className="h-3.5 w-3.5" />} onClick={() => openStudio(primaryKind)}>Open theme</Button>}
          <Button size="sm" variant="outline" icon={<Plus className="h-3.5 w-3.5" />} onClick={startNew}>New session</Button>
        </div>
      </div>

      <div className="mt-4">
        <WorkflowStepper step={step} maxStep={maxStep} onStep={goStep} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_318px]">
        <main className="min-w-0 space-y-4">
          {step === 1 && (
            <UploadStep
              references={references}
              analyses={analyses}
              uploading={uploading}
              dragging={dragging}
              setDragging={setDragging}
              uploadRef={uploadRef}
              onFiles={handleFiles}
              onRemove={removeReference}
              onKind={changeKind}
              onReplace={(id) => {
                setReplaceTarget(id);
                replaceRef.current?.click();
              }}
              provider={provider}
              useAI={useAI}
              setUseAI={setUseAI}
              onAnalyze={() => void runAnalysis()}
              analyzing={analyzing}
            />
          )}

          {step === 2 && (
            <AnalysisStep
              references={references}
              analyses={analyses}
              analyzing={analyzing}
              progress={analysisProgress}
              provider={provider}
              onCancel={() => abortRef.current?.abort()}
              onAnalyze={() => void runAnalysis()}
              onContinue={() => setStep(3)}
            />
          )}

          {step === 3 && effectiveOptions && primaryAnalysis && (
            <ReviewStep
              references={references}
              analyses={analyses}
              primaryAnalysis={primaryAnalysis}
              primaryReference={primaryReference}
              options={effectiveOptions}
              previewTheme={previewTheme}
              primaryGraphic={primaryGraphic}
              view={view}
              compareMode={compareMode}
              setCompareMode={setCompareMode}
              patchOptions={patchOptions}
              patchPalette={patchPalette}
              patchGeometry={patchGeometry}
              onKind={(id, kind) => void changeKind(id, kind)}
              onAnalyze={() => void runAnalysis()}
              onAccept={() => void acceptReconstruction()}
              busy={busy}
              showAllLayers={showAllLayers}
              setShowAllLayers={setShowAllLayers}
            />
          )}

          {step === 4 && theme && (
            <ThemeStep theme={theme} referenceKinds={referenceKinds} onBack={() => goStep(3)} onContinue={() => goStep(5)} />
          )}

          {step === 5 && theme && (
            <MotionStep
              theme={theme}
              primaryGraphic={primaryGraphic}
              view={view}
              referenceKinds={referenceKinds}
              motionTotals={motionTotals}
              playing={motionPlaying}
              playKey={motionPlayKey}
              onPlay={() => {
                setMotionPlaying(true);
                setMotionPlayKey((key) => key + 1);
              }}
              onComplete={() => setMotionPlaying(false)}
              onRebuild={() => void rebuildMotion()}
              busy={busy}
              onBack={() => goStep(4)}
              onContinue={() => goStep(6)}
            />
          )}

          {step === 6 && theme && (
            <ValidationStep
              theme={theme}
              validation={validation}
              packageResult={packageResult}
              checks={packageChecks}
              busy={busy}
              onValidate={() => void runValidation()}
              onRepair={() => void repairAndValidate()}
              onBack={() => goStep(5)}
              onContinue={() => goStep(7)}
            />
          )}

          {step === 7 && theme && (
            <StudioStep theme={theme} referenceKinds={referenceKinds} onOpen={openStudio} onBack={() => goStep(6)} onContinue={() => goStep(8)} />
          )}

          {step === 8 && theme && (
            <ExportStep
              theme={theme}
              packageResult={packageResult}
              validation={validation}
              exported={exported}
              busy={busy}
              onExport={() => void exportPackage()}
              onValidate={() => void runValidation()}
              onStudio={() => openStudio(primaryKind)}
              onPackages={() => navigate(`/packages?theme=${theme.id}`)}
              onNew={startNew}
            />
          )}
        </main>

        <aside className="min-w-0 space-y-3">
          <RailCard title="Reconstruction session" icon={<Sparkles className="h-3.5 w-3.5 text-accent" />}>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[11px] font-medium text-paper">{session?.name ?? 'Unsaved study'}</span>
                <Badge tone={step === 8 ? 'ok' : step >= 4 ? 'cyan' : 'neutral'}>{session?.status ?? 'draft'}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <RailMetric label="References" value={String(references.length)} />
                <RailMetric label="Analysed" value={String(analyses.length)} />
                <RailMetric label="Graphics" value={String(activeTheme?.graphics.length ?? 0)} />
                <RailMetric label="Layers" value={String(activeTheme?.graphics.reduce((n, graphic) => n + graphic.elements.length, 0) ?? 0)} />
              </div>
              <button onClick={startNew} className="flex w-full items-center justify-center gap-1 rounded-[4px] border border-ink-700 bg-ink-900/60 py-1.5 text-[10px] text-muted transition-colors hover:border-ink-600 hover:text-paper">
                <Plus className="h-3 w-3" /> Start another study
              </button>
            </div>
          </RailCard>

          <RailCard title="Generation engine" icon={<Cpu className="h-3.5 w-3.5 text-select" />}>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted">Vision</span>
                <span className="text-paper">{providerLabel}</span>
              </div>
              <p className="text-[10px] leading-relaxed text-muted">{provider?.detail ?? 'Checking configured providers…'}</p>
              {provider?.mode === 'ai' ? (
                <Switch checked={useAI} onChange={setUseAI} label="Use vision provider" description="Local pixel analysis always runs. Switch off for a fully offline, deterministic plan." />
              ) : (
                <div className="space-y-1.5">
                  <div className="rounded-[4px] border border-ink-700 bg-ink-900/50 p-2 text-[9.5px] leading-relaxed text-muted">
                    No paid provider is required. The local workflow is fully operational. For structured AI review, use one of the free paths below — keys, if any, stay on the server.
                  </div>
                  {(provider?.freeOptions ?? [
                    { id: 'ollama' as const, label: 'Ollama · local & free', detail: 'Install Ollama, pull a vision model and set OLLAMA_VISION_MODEL. No API key.' },
                    { id: 'gemini' as const, label: 'Google Gemini · free API tier', detail: 'Create a free Google AI Studio key and set GEMINI_API_KEY. Rate limits apply.' },
                  ]).map((option) => (
                    <div key={option.id} className="rounded-[4px] border border-select/20 bg-select/5 p-2">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.05em] text-select">{option.label}</p>
                      <p className="mt-0.5 text-[9px] leading-relaxed text-muted">{option.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </RailCard>

          {effectiveOptions && (
            <RailCard title="Palette" icon={<Palette className="h-3.5 w-3.5 text-accent" />}>
              <div className="grid grid-cols-4 gap-1.5">
                {PALETTE_ROLES.map((role) => (
                  <div key={role.key} title={`${role.label} · ${role.hint}`} className="group">
                    <span className="block h-7 rounded-[3px] border border-white/10" style={{ background: effectiveOptions.palette[role.key] }} />
                    <span className="mt-0.5 block truncate text-[8px] uppercase tracking-[0.04em] text-muted">{role.key}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 space-y-1 border-t border-ink-800 pt-2 text-[9px]">
                <div className="flex justify-between"><span className="text-muted">Display</span><span className="text-paper">{effectiveOptions.fontPairing === 'auto' ? fontPairingLabel('auto') : fontPairingLabel(effectiveOptions.fontPairing)}</span></div>
                <div className="flex justify-between"><span className="text-muted">Canvas</span><span className="text-paper">{effectiveOptions.canvasWidth} × {effectiveOptions.canvasHeight}</span></div>
                <div className="flex justify-between"><span className="text-muted">Primary</span><span className="text-paper">{primaryKind ? GRAPHIC_LABELS[primaryKind] : 'Style only'}</span></div>
              </div>
            </RailCard>
          )}

          {primaryAnalysis && (
            <RailCard title="Detected plan" icon={<Layers className="h-3.5 w-3.5 text-select" />}>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted">Confidence</span>
                  <span className="font-mono text-paper">{Math.round(primaryAnalysis.confidence * 100)}%</span>
                </div>
                <Progress value={primaryAnalysis.confidence} tone="select" />
                <div className="flex flex-wrap gap-1">
                  <Badge tone="cyan">{primaryAnalysis.provider}</Badge>
                  <Badge>{primaryAnalysis.regions.length} regions</Badge>
                  <Badge>{primaryAnalysis.style.typography}</Badge>
                </div>
                <div className="space-y-0.5">
                  {primaryAnalysis.inferred.slice(0, 3).map((note, index) => (
                    <p key={index} className="flex gap-1 text-[9px] leading-snug text-muted">
                      <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-accent/70" />
                      {note}
                    </p>
                  ))}
                </div>
              </div>
            </RailCard>
          )}

          {sessions.length > 0 && (
            <RailCard title="Recent studies" icon={<RefreshCw className="h-3.5 w-3.5 text-muted" />}>
              <div className="space-y-0.5">
                {sessions.slice(0, 5).map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => applySession(entry)}
                    className={cn(
                      'flex w-full items-center gap-1.5 rounded-[3px] px-1 py-1 text-left transition-colors hover:bg-ink-800',
                      session?.id === entry.id && 'bg-select/8',
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', entry.status === 'exported' ? 'bg-ok' : entry.status === 'failed' ? 'bg-live' : 'bg-select')} />
                    <span className="min-w-0 flex-1 truncate text-[9.5px] text-paper">{entry.name}</span>
                    <span className="shrink-0 text-[8px] text-muted">{relativeTime(entry.updatedAt)}</span>
                  </button>
                ))}
              </div>
            </RailCard>
          )}
        </aside>
      </div>

      <input
        ref={replaceRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file && replaceTarget) void replaceReference(replaceTarget, file);
          event.target.value = '';
          setReplaceTarget(null);
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 1 — upload                                                     */
/* ------------------------------------------------------------------ */

function UploadStep({
  references,
  analyses,
  uploading,
  dragging,
  setDragging,
  uploadRef,
  onFiles,
  onRemove,
  onKind,
  onReplace,
  provider,
  useAI,
  setUseAI,
  onAnalyze,
  analyzing,
}: {
  references: ReferenceImageRecord[];
  analyses: ReferenceAnalysis[];
  uploading: boolean;
  dragging: boolean;
  setDragging: (value: boolean) => void;
  uploadRef: MutableRefObject<HTMLInputElement | null>;
  onFiles: (files: FileList | File[]) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onKind: (id: string, kind: ReferenceKind) => Promise<void>;
  onReplace: (id: string) => void;
  provider: ProviderInfo | null;
  useAI: boolean;
  setUseAI: (value: boolean) => void;
  onAnalyze: () => void;
  analyzing: boolean;
}) {
  const reconstructable = references.filter((reference) => reference.kind !== 'unknown').length;
  const styleOnly = references.length - reconstructable;
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={1}
        title="Upload reference images"
        subtitle="Use one scoreboard, or a small reference set covering the graphics you want to match. The uploaded image is analysed, never embedded as the final graphic."
        right={<Badge tone="neutral"><Images className="h-2.5 w-2.5" /> {references.length} / 8</Badge>}
      />
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void onFiles(event.dataTransfer.files);
        }}
        className={cn(
          'flex min-h-[150px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed px-4 py-6 text-center transition-colors',
          dragging ? 'border-accent bg-accent/5' : 'border-ink-600 bg-ink-850 hover:border-select/40 hover:bg-ink-800/70',
        )}
      >
        <input
          ref={uploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void onFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-600 bg-ink-900 text-select">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
        </span>
        <span className="text-[13px] font-medium text-paper">{uploading ? 'Preparing references…' : 'Drop PNG, JPG, JPEG or WEBP references'}</span>
        <span className="max-w-[540px] text-[10.5px] leading-relaxed text-muted">Large screenshots are downscaled locally before analysis. Up to eight images; each source is converted to a compressed preview for the session, not used for broadcast output.</span>
        <span className="mt-1 inline-flex items-center gap-1 rounded-[4px] border border-ink-600 bg-ink-900 px-2 py-1 text-[10px] text-muted"><ImagePlus className="h-3 w-3" /> Browse files</span>
      </label>

      {references.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {references.map((reference, index) => {
            const analysis = analyses.find((entry) => entry.referenceId === reference.id);
            return (
              <article key={reference.id} className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
                <div className="flex items-center gap-2 border-b border-ink-700 px-2.5 py-1.5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Reference {String(index + 1).padStart(2, '0')}</span>
                  {analysis && <Badge tone="ok"><Check className="h-2 w-2" /> {Math.round(analysis.confidence * 100)}%</Badge>}
                  <span className="ml-auto text-[9px] text-muted">{reference.width} × {reference.height}</span>
                </div>
                <div className="relative aspect-video overflow-hidden bg-[#05070b]">
                  <img src={reference.dataUrl} alt={reference.name} className="absolute inset-0 h-full w-full object-contain" />
                  <span className="absolute left-2 top-2 rounded-[2px] bg-black/65 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-white/70">{kindLabel(reference.kind)}</span>
                  {analysis && (
                    <div className="absolute bottom-2 left-2 flex gap-1">
                      {analysis.swatches.slice(0, 6).map((swatch, swatchIndex) => (
                        <span key={`${swatch.color}-${swatchIndex}`} className="h-3 w-3 rounded-[2px] border border-white/25" style={{ background: swatch.color }} />
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-2 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-[11px] font-medium text-paper">{reference.name}</p>
                    <span className="shrink-0 text-[9px] text-muted">{(reference.bytes / 1024).toFixed(0)} KB</span>
                  </div>
                  <Field label={reference.kind === 'unknown' ? 'Graphic type · choose one' : 'Graphic type'} className="[&>label]:text-[9px]">
                    <Select
                      value={reference.kind}
                      onChange={(event) => void onKind(reference.id, event.target.value as ReferenceKind)}
                      className={cn('h-7 text-[10.5px]', reference.kind === 'unknown' && 'border-[#b45309]/70 bg-[#fff7ed]')}
                    >
                      <option value="unknown">Style reference only — no layout reconstruction</option>
                      {GRAPHIC_KEYS.map((key) => <option key={key} value={key}>{GRAPHIC_LABELS[key]}</option>)}
                    </Select>
                  </Field>
                  {reference.kind === 'unknown' && (
                    <p className="text-[8.5px] leading-snug text-[#92400e]">Set the type you see in this image. A scoreboard screenshot must not be reconstructed as a Playing XI, batting card or event.</p>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Button size="xs" variant="outline" icon={<RefreshCw className="h-3 w-3" />} onClick={() => onReplace(reference.id)}>Replace</Button>
                    <Button size="xs" variant="ghost" icon={<Trash2 className="h-3 w-3" />} onClick={() => void onRemove(reference.id)}>Remove</Button>
                    {analysis && <span className="ml-auto text-[9px] text-muted">{analysis.regions.length} layers detected</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
        {references.length > 0 && reconstructable === 0 && (
          <div className="mb-2 flex items-start gap-2 rounded-[4px] border border-[#b45309]/30 bg-[#fff7ed] px-2.5 py-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#92400e]" />
            <p className="text-[9.5px] leading-relaxed text-[#92400e]">
              Every reference is currently style-only. Assign the graphic type you see in at least one image so the composition can be reconstructed. A style-only reference contributes palette and typography but no layout.
            </p>
          </div>
        )}
        {styleOnly > 0 && reconstructable > 0 && (
          <div className="mb-2 flex items-start gap-2 rounded-[4px] border border-[#b45309]/25 bg-[#fff7ed] px-2.5 py-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#92400e]" />
            <p className="text-[9px] leading-relaxed text-[#92400e]">{styleOnly} reference{styleOnly === 1 ? ' is' : 's are'} style-only. Choose a graphic type on those images if you want their composition rebuilt.</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-paper">Analyse references</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-muted">
              {provider?.mode === 'ai' ? 'Local pixel analysis plus structured vision review. Text remains data-bound and editable.' : 'Deterministic local analysis extracts palette, panel bounds, accent rules and layer regions. No API key required.'}
            </p>
          </div>
          {provider?.mode === 'ai' && <Switch checked={useAI} onChange={setUseAI} label="Vision review" />}
          <Button
            size="md"
            variant="primary"
            icon={<Sparkles className="h-4 w-4" />}
            onClick={onAnalyze}
            disabled={!references.length || uploading || analyzing || reconstructable === 0}
            loading={analyzing}
          >
            {references.length > 0 && reconstructable === 0 ? 'Assign a graphic type' : analyses.length ? 'Re-analyse references' : `Analyse ${references.length || ''} reference${references.length === 1 ? '' : 's'}`}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2 — analysis                                                   */
/* ------------------------------------------------------------------ */

function AnalysisStep({
  references,
  analyses,
  analyzing,
  progress,
  provider,
  onCancel,
  onAnalyze,
  onContinue,
}: {
  references: ReferenceImageRecord[];
  analyses: ReferenceAnalysis[];
  analyzing: boolean;
  progress: { current: number; total: number; label: string; detail: string; phase?: 'prepare' | 'pixels' | 'provider' | 'plan' | 'render' };
  provider: ProviderInfo | null;
  onCancel: () => void;
  onAnalyze: () => void;
  onContinue: () => void;
}) {
  const current = references[Math.min(progress.current, references.length - 1)];
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!analyzing) {
      setElapsed(0);
      return;
    }
    setElapsed(0);
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [analyzing]);
  const order = ['pixels', 'provider', 'plan', 'render'] as const;
  const activePhase = progress.phase && progress.phase !== 'prepare' ? progress.phase : 'pixels';
  const activeIndex = order.indexOf(activePhase as (typeof order)[number]);
  const progressValue = analyzing
    ? Math.min(0.92, Math.max((progress.total ? progress.current / progress.total : 0) * 0.2, 0.12 + (elapsed / 75) * 0.78))
    : analyses.length
      ? 1
      : 0;
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  const stages = [
    { id: 'pixels', label: 'Pixel pass', detail: 'Palette, panel bounds and segment detection' },
    { id: 'provider', label: provider?.mode === 'ai' ? `${providerName(provider.preferred)} review` : 'Local plan', detail: provider?.mode === 'ai' ? 'Structured vision analysis (usually 20–60s)' : 'Deterministic local layout plan' },
    { id: 'plan', label: 'Validate plan', detail: 'Normalise colours, fonts, regions and confidence' },
    { id: 'render', label: 'Build preview', detail: 'Render editable layers and motion' },
  ];
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={2}
        title={analyzing ? 'Reconstructing the design plan' : 'Analysis complete'}
        subtitle={analyzing ? 'Measuring palette, luminance, panel geometry, accent rules and visual hierarchy. Nothing is sent to a provider unless AI vision is enabled.' : 'Review the structured plan, then correct colours, geometry and typography before rendering.'}
        right={<Badge tone={analyzing ? 'live' : 'ok'}>{analyzing ? 'Analysing' : `${analyses.length} plans`}</Badge>}
      />
      {analyzing ? (
        <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
          <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_260px]">
            <div className="relative aspect-video overflow-hidden bg-[#05070b]">
              {current && <img src={current.dataUrl} alt={current.name} className="absolute inset-0 h-full w-full object-contain opacity-80" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-select/40 bg-black/50 text-select backdrop-blur">
                  <ScanLine className="h-5 w-5 animate-pulse" />
                </span>
                <div>
                  <p className="text-[12px] font-medium text-white">{progress.label || 'Preparing reference'}</p>
                  <p className="mt-1 max-w-[320px] text-[10px] leading-relaxed text-white/60">{progress.detail}</p>
                </div>
              </div>
            </div>
            <div className="space-y-3 border-t border-ink-700 p-3 md:border-l md:border-t-0">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted">Progress</span>
                <span className="font-mono text-paper">{Math.round(progressValue * 100)}% · {clock}</span>
              </div>
              <Progress value={progressValue} />
              <div className="flex items-center justify-between text-[9px] text-muted">
                <span>{progress.current} / {progress.total || references.length} reference{references.length === 1 ? '' : 's'}</span>
                <span>{elapsed >= 20 ? 'Still working — provider can take up to 90s' : 'Working'}</span>
              </div>
              <div className="space-y-1.5 border-t border-ink-800 pt-2">
                {stages.map((stage, index) => {
                  const done = index < activeIndex || (!analyzing && analyses.length > 0);
                  const active = analyzing && index === activeIndex;
                  return (
                    <div key={stage.id} className="flex items-start gap-2">
                      {done ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-ok" /> : active ? <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-select" /> : <span className="mt-1 h-2 w-2 shrink-0 rounded-full border border-ink-600" />}
                      <div className="min-w-0">
                        <p className={active ? 'text-[9.5px] font-medium text-paper' : done ? 'text-[9.5px] text-paper/70' : 'text-[9.5px] text-muted'}>{stage.label}</p>
                        <p className="text-[8px] leading-snug text-muted">{stage.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-1.5 border-t border-ink-800 pt-2">
                {references.map((reference, index) => {
                  const done = analyses.some((analysis) => analysis.referenceId === reference.id);
                  const active = index === progress.current && !done;
                  return (
                    <div key={reference.id} className="flex items-center gap-2 rounded-[3px] border border-ink-700 bg-ink-900/50 px-2 py-1">
                      {done ? <CheckCircle2 className="h-3 w-3 text-ok" /> : active ? <Loader2 className="h-3 w-3 animate-spin text-select" /> : <span className="h-3 w-3 rounded-full border border-ink-600" />}
                      <span className="min-w-0 flex-1 truncate text-[9.5px] text-paper">{reference.name}</span>
                      <span className="text-[8px] uppercase tracking-[0.05em] text-muted">{kindLabel(reference.kind)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="border-t border-ink-800 pt-2">
                <p className="text-[9px] leading-relaxed text-muted">{provider?.mode === 'ai' ? provider.detail : 'Local analysis runs entirely in this browser session. Cancel preserves every upload.'}</p>
              </div>
              <Button size="xs" variant="outline" onClick={onCancel} icon={<X className="h-3 w-3" />}>Cancel</Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {analyses.map((analysis) => {
            const reference = references.find((entry) => entry.id === analysis.referenceId);
            return (
              <article key={analysis.id} className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
                <div className="flex items-center gap-2">
                  <Badge tone="ok"><CheckCircle2 className="h-2.5 w-2.5" /> {Math.round(analysis.confidence * 100)}%</Badge>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-paper">{reference?.name}</span>
                  <span className="text-[8.5px] uppercase tracking-[0.05em] text-muted">{kindLabel(analysis.kind)}</span>
                </div>
                <div className="mt-2 flex gap-1">
                  {analysis.swatches.slice(0, 8).map((swatch, index) => (
                    <span key={`${swatch.color}-${index}`} title={`${swatch.color}${swatch.role ? ` · ${swatch.role}` : ''}`} className="h-5 flex-1 rounded-[2px] border border-white/10" style={{ background: swatch.color }} />
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-[8.5px] text-muted">
                  <span>{analysis.regions.length} regions</span>
                  <span>{analysis.style.typography}</span>
                  <span>{analysis.provider}</span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-muted">{analysis.notes[0]}</p>
              </article>
            );
          })}
          {!analyses.length && (
            <div className="col-span-full rounded-[7px] border border-dashed border-ink-600 p-6 text-center">
              <p className="text-[12px] text-paper">No analysis yet.</p>
              <p className="mt-1 text-[10px] text-muted">Run the analyser to build a structured reconstruction plan.</p>
              <Button className="mt-3" size="sm" variant="primary" onClick={onAnalyze} icon={<Sparkles className="h-3.5 w-3.5" />}>Analyse references</Button>
            </div>
          )}
        </div>
      )}
      {!analyzing && analyses.length > 0 && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onAnalyze} icon={<RefreshCw className="h-3.5 w-3.5" />}>Analyse again</Button>
          <Button variant="primary" onClick={onContinue} icon={<ArrowRight className="h-3.5 w-3.5" />}>Review reconstruction</Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3 — review                                                     */
/* ------------------------------------------------------------------ */

function ReviewStep({
  references,
  analyses,
  primaryAnalysis,
  primaryReference,
  options,
  previewTheme,
  primaryGraphic,
  view,
  compareMode,
  setCompareMode,
  patchOptions,
  patchPalette,
  patchGeometry,
  onKind,
  onAnalyze,
  onAccept,
  busy,
  showAllLayers,
  setShowAllLayers,
}: {
  references: ReferenceImageRecord[];
  analyses: ReferenceAnalysis[];
  primaryAnalysis: ReferenceAnalysis;
  primaryReference?: ReferenceImageRecord;
  options: ReconstructionOptions;
  previewTheme: Theme | null;
  primaryGraphic?: Graphic;
  view: Record<string, unknown>;
  compareMode: ComparisonMode;
  setCompareMode: (mode: ComparisonMode) => void;
  patchOptions: (patch: Partial<ReconstructionOptions>) => void;
  patchPalette: (role: keyof EntityPalette, value: string) => void;
  patchGeometry: (role: 'x' | 'y' | 'w' | 'h' | 'radius', value: number) => void;
  onKind: (referenceId: string, kind: ReferenceKind) => void;
  onAnalyze: () => void;
  onAccept: () => void;
  busy: string | null;
  showAllLayers: boolean;
  setShowAllLayers: (value: boolean) => void;
}) {
  const regions = showAllLayers ? primaryAnalysis.regions : primaryAnalysis.regions.slice(0, 8);
  const known = isGraphicKind(primaryAnalysis.kind);
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={3}
        title="Review the reconstruction plan"
        subtitle="This is a live editable render, not the uploaded screenshot. Correct the palette, canvas and panel geometry; every layer remains editable in the studio."
        right={<div className="flex items-center gap-1.5"><Badge tone="cyan"><Cpu className="h-2.5 w-2.5" /> {primaryAnalysis.provider}</Badge><Badge tone="ok">{Math.round(primaryAnalysis.confidence * 100)}% confidence</Badge></div>}
      />
      {!known && (
        <div className="flex flex-wrap items-center gap-2 rounded-[7px] border border-[#b45309]/30 bg-[#fff7ed] px-3 py-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#92400e]" />
          <p className="min-w-0 flex-1 text-[10px] leading-relaxed text-[#92400e]">This reference is set to style-only, so no composition is being rebuilt. Choose the graphic you actually see to reconstruct its layout.</p>
          <Select
            value={primaryAnalysis.kind}
            onChange={(event) => onKind(primaryAnalysis.referenceId, event.target.value as ReferenceKind)}
            className="h-7 w-[240px] border-[#b45309]/50 bg-white text-[10px]"
          >
            <option value="unknown">Choose graphic type…</option>
            {GRAPHIC_KEYS.map((key) => <option key={key} value={key}>{GRAPHIC_LABELS[key]}</option>)}
          </Select>
        </div>
      )}

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.35fr)_minmax(330px,0.65fr)]">
        <div className="min-w-0 space-y-3">
          <ComparisonViewer
            reference={primaryReference}
            graphic={primaryGraphic}
            view={view}
            mode={compareMode}
            onMode={setCompareMode}
            background={`linear-gradient(125deg, ${options.palette.bg}, ${options.palette.bgAlt})`}
          />

          <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Extracted palette</p>
                <p className="mt-0.5 text-[9px] text-muted">Editable tokens — every generated graphic reads from this palette.</p>
              </div>
              <Badge tone="neutral">{primaryAnalysis.swatches.length} samples</Badge>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              {PALETTE_ROLES.map((role) => (
                <div key={role.key} className="rounded-[4px] border border-ink-700 bg-ink-900/50 p-1.5">
                  <ColorField value={options.palette[role.key]} onChange={(value) => patchPalette(role.key, value)} />
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="text-[8.5px] font-semibold uppercase tracking-[0.05em] text-muted">{role.label}</span>
                    <span className="text-[7.5px] text-muted">{role.key}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Detected layers</p>
                <p className="mt-0.5 text-[9px] text-muted">Region geometry guides the SVG/HTML reconstruction. Text stays data-bound.</p>
              </div>
              <button onClick={() => setShowAllLayers(!showAllLayers)} className="text-[9px] text-select hover:text-paper">{showAllLayers ? 'Show less' : `Show all ${primaryAnalysis.regions.length}`}</button>
            </div>
            <div className="mt-2 divide-y divide-ink-800">
              {regions.map((region) => (
                <div key={region.id} className="flex items-center gap-2 py-1.5">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-[2px] border border-white/20" style={{ background: region.color ?? options.palette.line }} />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-paper">{region.name}</span>
                  <span className="shrink-0 rounded-[2px] bg-ink-800 px-1 py-px text-[8px] uppercase tracking-[0.05em] text-muted">{region.type}</span>
                  <span className="w-[90px] shrink-0 text-right font-mono text-[8px] text-muted">{Math.round(region.x * 100)},{Math.round(region.y * 100)} · {Math.round(region.w * 100)}×{Math.round(region.h * 100)}</span>
                  <span className={cn('w-[32px] shrink-0 text-right font-mono text-[8px]', region.inferred ? 'text-[#92400e]' : 'text-ok')}>{Math.round(region.confidence * 100)}%</span>
                </div>
              ))}
            </div>
            <div className="mt-2 border-t border-ink-800 pt-2">
              <p className="text-[8px] font-semibold uppercase tracking-[0.09em] text-muted">Detected components</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {primaryAnalysis.plan.components.map((component) => (
                  <span key={component} className="rounded-[2px] border border-ink-700 bg-ink-900/60 px-1.5 py-0.5 text-[8px] text-muted">{component}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Theme controls</p>
            <div className="mt-2 space-y-2.5">
              <Field label="Reconstruct as" hint="source composition">
                <Select
                  value={primaryAnalysis.kind}
                  onChange={(event) => onKind(primaryAnalysis.referenceId, event.target.value as ReferenceKind)}
                  className={cn('h-8 text-[10.5px]', !known && 'border-[#b45309]/70 bg-[#fff7ed]')}
                >
                  <option value="unknown">Style reference only</option>
                  {GRAPHIC_KEYS.map((key) => <option key={key} value={key}>{GRAPHIC_LABELS[key]}</option>)}
                </Select>
              </Field>
              <Field label="Theme name"><Input value={options.themeName} onChange={(event) => patchOptions({ themeName: event.target.value })} className="h-8" /></Field>
              <Field label="Tagline" hint="appears in the theme library"><Input value={options.tagline} onChange={(event) => patchOptions({ tagline: event.target.value })} className="h-8" /></Field>
              {primaryAnalysis.kind === 'scoreboard' && (
                <Field label="Reference treatment" hint="pixel match or editable vector">
                  <Select
                    value={options.reconstructionMode ?? 'vector'}
                    onChange={(event) => {
                      const mode = event.target.value as NonNullable<ReconstructionOptions['reconstructionMode']>;
                      patchOptions({
                        reconstructionMode: mode,
                        ...(mode === 'vector' ? { exactImage: undefined, exactAspect: undefined } : {}),
                      });
                    }}
                    className="h-8 text-[10.5px]"
                  >
                    <option value="vector">Editable vector · live numbers</option>
                    <option value="exact-ticker">Exact still · numbers will not change</option>
                  </Select>
                  {options.reconstructionMode === 'exact-ticker' && (
                    <p className="mt-1 text-[8.5px] leading-relaxed text-muted">
                      {options.exactImage ? 'Pixel-exact still image including source logos. Scores and names stay frozen. Switch to editable vector for live match data and blank logo areas.' : 'Preparing the exact ticker crop…'}
                    </p>
                  )}
                  {options.reconstructionMode === 'vector' && (
                    <p className="mt-1 text-[8.5px] leading-relaxed text-muted">Same segment layout, but every score, over, ball and player value is editable and data-bound.</p>
                  )}
                </Field>
              )}
              {primaryAnalysis.kind === 'scoreboard' && options.reconstructionMode === 'vector' && (
                <Field label="Scoreboard layout" hint="override the detected composition">
                  <Select
                    value={options.scoreboardLayout ?? 'auto'}
                    onChange={(event) => patchOptions({ scoreboardLayout: event.target.value as ReconstructionOptions['scoreboardLayout'] })}
                    className="h-8 text-[10.5px]"
                  >
                    <option value="auto">Auto · from reference</option>
                    <option value="segmented">Segmented horizontal bar</option>
                    <option value="split">Split team panels + VS</option>
                    <option value="simple">Simple single bar</option>
                  </Select>
                </Field>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Field label="Font direction">
                  <Select value={options.fontPairing} onChange={(event) => patchOptions({ fontPairing: event.target.value })} className="h-8 text-[10.5px]">
                    {FONT_PAIRINGS.map((pair) => <option key={pair.id} value={pair.id}>{pair.label}</option>)}
                  </Select>
                </Field>
                <Field label="Canvas">
                  <Select
                    value={`${options.canvasWidth}x${options.canvasHeight}`}
                    onChange={(event) => {
                      const [width, height] = event.target.value.split('x').map(Number);
                      patchOptions({ canvasWidth: width, canvasHeight: height });
                    }}
                    className="h-8 text-[10.5px]"
                  >
                    <option value="1920x1080">1920 × 1080 · HD</option>
                    <option value="1280x720">1280 × 720 · HD ready</option>
                    <option value="3840x2160">3840 × 2160 · UHD</option>
                  </Select>
                </Field>
              </div>
              <div className="rounded-[4px] border border-ink-700 bg-ink-900/50 p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-muted">Primary panel geometry</span>
                  <span className="text-[8px] text-muted">normalised</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {([
                    ['x', 'X'],
                    ['y', 'Y'],
                    ['w', 'Width'],
                    ['h', 'Height'],
                  ] as const).map(([role, label]) => (
                    <div key={role}>
                      <div className="flex items-center justify-between text-[8px] text-muted"><span>{label}</span><span className="font-mono">{Math.round(options.geometry[role] * 100)}%</span></div>
                      <Slider value={options.geometry[role]} onChange={(value) => patchGeometry(role, value)} min={0} max={role === 'w' || role === 'h' ? 1 : 0.92} step={0.005} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[8px] text-muted">Corner radius</span>
                  <NumberField value={options.geometry.radius} onChange={(value) => patchGeometry('radius', value)} min={0} max={80} suffix="px" className="w-[92px]" />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Reference set</p>
              <Badge tone="neutral">{references.length}</Badge>
            </div>
            <div className="mt-2 space-y-1">
              {references.map((reference) => {
                const analysis = analyses.find((entry) => entry.referenceId === reference.id);
                return (
                  <div key={reference.id} className="flex items-center gap-1.5 rounded-[3px] border border-ink-700 bg-ink-900/50 px-1.5 py-1">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: analysis?.palette.accent ?? '#94a3b8' }} />
                    <span className="min-w-0 flex-1 truncate text-[9.5px] text-paper">{reference.name}</span>
                    <span className="text-[8px] uppercase tracking-[0.04em] text-muted">{kindLabel(reference.kind)}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 rounded-[4px] border border-ink-700 bg-ink-900/50 p-2">
              <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-muted">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#92400e]" />
                Fonts and exact spacing are inferred from a raster image. Text copy is data-bound; correct wording and detailed shapes in Design Studio.
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" icon={<RefreshCw className="h-3 w-3" />} onClick={onAnalyze}>Re-analyse</Button>
              {previewTheme && <Badge tone="ok">{previewTheme.graphics.length} graphics ready</Badge>}
            </div>
          </div>

          <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Inferred properties</p>
            <div className="mt-1.5 max-h-[180px] space-y-1 overflow-y-auto pr-1">
              {primaryAnalysis.inferred.map((note, index) => (
                <p key={index} className="flex gap-1.5 text-[9px] leading-snug text-muted">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[#b45309]" />
                  {note}
                </p>
              ))}
              {primaryAnalysis.notes.map((note, index) => (
                <p key={`note-${index}`} className="flex gap-1.5 text-[9px] leading-snug text-muted">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-select" />
                  {note}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border border-ink-700 bg-ink-850 p-3">
        <div>
          <p className="text-[11px] font-medium text-paper">Accept this reconstruction?</p>
          <p className="mt-0.5 text-[9.5px] text-muted">Generating creates all 19 graphics, editable motion and a saved theme document. Intermediate state stays in the session.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onAnalyze} icon={<RotateCcw className="h-3.5 w-3.5" />}>Regenerate plan</Button>
          <Button variant="primary" onClick={onAccept} loading={Boolean(busy)} icon={<Sparkles className="h-4 w-4" />}>Accept & generate theme</Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 4 — theme                                                      */
/* ------------------------------------------------------------------ */

function ThemeStep({ theme, referenceKinds, onBack, onContinue }: { theme: Theme; referenceKinds: Set<GraphicKey>; onBack: () => void; onContinue: () => void }) {
  const layers = theme.graphics.reduce((n, graphic) => n + graphic.elements.length, 0);
  const tracks = theme.graphics.reduce((n, graphic) => n + graphic.animations.length, 0);
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={4}
        title="Complete theme generated"
        subtitle="The uploaded design now drives a full 19-graphic broadcast identity. Every unprovided graphic keeps the same palette, typography and shape language."
        right={<Badge tone="ok"><CheckCircle2 className="h-2.5 w-2.5" /> Saved to studio</Badge>}
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <MetricCard label="Graphics" value={theme.graphics.length} detail="one source of truth" />
        <MetricCard label="Editable layers" value={layers} detail="independent SVG / HTML" />
        <MetricCard label="Motion tracks" value={tracks} detail="entrance + exit" />
        <MetricCard label="Reference-derived" value={referenceKinds.size} detail="custom layouts" />
      </div>
      <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
        <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Graphic package</p>
            <p className="mt-0.5 text-[9px] text-muted">Reference-derived graphics show a cyan dot. All others reuse the identity.</p>
          </div>
          <Badge tone="neutral">19 graphics</Badge>
        </div>
        <div className="grid gap-px bg-ink-700 sm:grid-cols-2 lg:grid-cols-3">
          {theme.graphics.map((graphic) => {
            const derived = referenceKinds.has(graphic.key as GraphicKey);
            return (
              <div key={graphic.key} className="bg-ink-850 p-2.5">
                <div className="flex items-center gap-1.5">
                  <span className={cn('h-1.5 w-1.5 rounded-full', derived ? 'bg-select' : 'bg-ink-500')} />
                  <p className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-paper">{graphic.name}</p>
                  {derived && <Badge tone="cyan">ref</Badge>}
                </div>
                <div className="mt-1 flex items-center justify-between text-[8.5px] text-muted">
                  <span>{graphic.elements.length} layers</span>
                  <span>{graphic.animations.length} tracks</span>
                  <span className="font-mono">{graphic.width}×{graphic.height}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="outline" onClick={onBack} icon={<ArrowLeft className="h-3.5 w-3.5" />}>Back to review</Button>
        <Button variant="primary" onClick={onContinue} icon={<ArrowRight className="h-3.5 w-3.5" />}>Generate motion</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 5 — motion                                                     */
/* ------------------------------------------------------------------ */

function MotionStep({
  theme,
  primaryGraphic,
  view,
  referenceKinds,
  motionTotals,
  playing,
  playKey,
  onPlay,
  onComplete,
  onRebuild,
  busy,
  onBack,
  onContinue,
}: {
  theme: Theme;
  primaryGraphic?: Theme['graphics'][number];
  view: Record<string, unknown>;
  referenceKinds: Set<GraphicKey>;
  motionTotals: { tracks: number; frames: number; out: number };
  playing: boolean;
  playKey: number;
  onPlay: () => void;
  onComplete: () => void;
  onRebuild: () => void;
  busy: string | null;
  onBack: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={5}
        title="Editable motion generated"
        subtitle="Every reference-derived graphic receives one-shot choreography: entrance, hold and exit where the format calls for it. Persistent scoreboards and summaries hold on air."
        right={<Badge tone="ok"><Clapperboard className="h-2.5 w-2.5" /> {motionTotals.tracks} tracks</Badge>}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
          <div className="flex items-center justify-between border-b border-ink-700 px-2.5 py-1.5">
            <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Motion preview</span>
            <Button size="xs" variant="outline" onClick={onPlay} icon={playing ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}>{playing ? 'Playing once' : 'Play once'}</Button>
          </div>
          <div className="relative aspect-video overflow-hidden bg-[#05070b]">
            <BroadcastBackdrop />
            {primaryGraphic && (
              <ScaledStage
                graphic={primaryGraphic}
                data={buildMatchView({ ...STARTER_MATCHES[0], themeId: theme.id }) as Record<string, unknown>}
                playing={playing}
                loop={false}
                mode="preview"
                playKey={playKey}
                onComplete={onComplete}
                className="absolute inset-0"
              />
            )}
          </div>
          <div className="flex items-center justify-between border-t border-ink-700 px-2.5 py-1.5 text-[8.5px] text-muted">
            <span>Plays once · stops · no loop</span>
            <span>{playing ? 'Animating' : 'Held frame'}</span>
          </div>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <MetricCard label="Tracks" value={motionTotals.tracks} detail="editable" />
            <MetricCard label="Keyframes" value={motionTotals.frames} detail="sampled" />
            <MetricCard label="With exit" value={motionTotals.out} detail="one-shot" />
          </div>
          <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
            <div className="border-b border-ink-700 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Per-graphic motion</div>
            <div className="max-h-[285px] overflow-y-auto">
              {theme.graphics.map((graphic) => {
                const summary = motionSummary(graphic);
                return (
                  <div key={graphic.key} className="flex items-center gap-2 border-b border-ink-800/70 px-2.5 py-1 last:border-0">
                    <span className={cn('h-1 w-1 rounded-full', referenceKinds.has(graphic.key as GraphicKey) ? 'bg-select' : 'bg-ink-500')} />
                    <span className="min-w-0 flex-1 truncate text-[9.5px] text-paper">{graphic.name}</span>
                    <span className="w-10 text-right text-[8px] text-muted">{summary.tracks} trk</span>
                    <span className="w-12 text-right text-[8px] text-muted">{summary.hasOut ? 'in/out' : 'hold'}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="rounded-[6px] border border-ink-700 bg-ink-850 p-2.5">
            <p className="text-[9px] leading-relaxed text-muted">Built-in event choreography remains authored. This action rebuilds motion only for the reference-derived layouts, keeping every keyframe editable in Animation Studio.</p>
            <Button className="mt-2" size="xs" variant="outline" onClick={onRebuild} loading={Boolean(busy)} icon={<Wand2 className="h-3 w-3" />}>Rebuild reconstructed motion</Button>
          </div>
        </div>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="outline" onClick={onBack} icon={<ArrowLeft className="h-3.5 w-3.5" />}>Back to theme</Button>
        <Button variant="primary" onClick={onContinue} icon={<ArrowRight className="h-3.5 w-3.5" />}>Validate package</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 6 — validation                                                 */
/* ------------------------------------------------------------------ */

function ValidationStep({
  theme,
  validation,
  packageResult,
  checks,
  busy,
  onValidate,
  onRepair,
  onBack,
  onContinue,
}: {
  theme: Theme;
  validation: ExportResult['validation'] | null;
  packageResult: ExportResult | null;
  checks: ReconstructionCheck[];
  busy: string | null;
  onValidate: () => void;
  onRepair: () => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={6}
        title="Validate the complete package"
        subtitle="Checks the actual ZIP contents: manifest, theme, all 19 graphic documents, animation and component references, bundled assets, sample data and renderer dependencies."
        right={<Badge tone={validation?.ok ? 'ok' : validation ? 'live' : 'neutral'}>{validation ? (validation.ok ? 'Package valid' : `${validation.errors.length} errors`) : 'Not validated'}</Badge>}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Graphics" value={theme.graphics.length} detail="required 19" />
        <MetricCard label="Layers" value={theme.graphics.reduce((n, graphic) => n + graphic.elements.length, 0)} detail="documented" />
        <MetricCard label="Assets" value={packageResult?.manifest.assets.length ?? 0} detail="bundled" />
        <MetricCard label="ZIP" value={packageResult ? `${(packageResult.size / 1024 / 1024).toFixed(1)} MB` : '—'} detail={packageResult?.filename ?? 'not built'} />
      </div>

      <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-ok" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Package validation</span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <Button size="xs" variant="outline" onClick={onValidate} loading={Boolean(busy)} icon={<RefreshCw className="h-3 w-3" />}>{validation ? 'Revalidate' : 'Validate package'}</Button>
            {validation && !validation.ok && <Button size="xs" variant="primary" onClick={onRepair} icon={<RotateCcw className="h-3 w-3" />}>Repair & retry</Button>}
          </div>
        </div>
        {!validation ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <ShieldCheck className="h-7 w-7 text-select" />
            <p className="mt-2 text-[12px] font-medium text-paper">Build the archive and inspect every file</p>
            <p className="mt-1 max-w-[460px] text-[10px] leading-relaxed text-muted">Validation reads the generated ZIP, parses JSON documents and resolves relative asset paths. Success is only reported when the complete package is renderable.</p>
            <Button className="mt-3" variant="primary" onClick={onValidate} loading={Boolean(busy)} icon={<ShieldCheck className="h-4 w-4" />}>Run validation</Button>
          </div>
        ) : (
          <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="p-2.5">
              <div className="grid gap-1 sm:grid-cols-2">
                {checks.map((check) => (
                  <div key={check.id} className={cn('flex items-start gap-1.5 rounded-[4px] border px-2 py-1.5', check.ok ? 'border-ok/20 bg-ok/5' : 'border-live/20 bg-live/5')}>
                    {check.ok ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-ok" /> : <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-live" />}
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-medium text-paper">{check.label}</p>
                      <p className="text-[8px] leading-snug text-muted">{check.detail}</p>
                    </div>
                  </div>
                ))}
                {!checks.length && [...validation.errors, ...validation.warnings, ...validation.info].map((issue, index) => (
                  <div key={index} className="flex items-start gap-1.5 rounded-[4px] border border-ink-700 px-2 py-1.5">
                    {issue.level === 'error' ? <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-live" /> : issue.level === 'warning' ? <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#92400e]" /> : <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-ok" />}
                    <p className="text-[9px] leading-snug text-muted">{issue.message}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t border-ink-700 p-2.5 lg:border-l lg:border-t-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Outcome</p>
              <div className="mt-1.5 rounded-[4px] border border-ink-700 bg-ink-900/50 p-2">
                <p className={cn('text-[18px] font-cond font-semibold', validation.ok ? 'text-ok' : 'text-live')}>{validation.ok ? 'Ready for broadcast' : 'Not ready'}</p>
                <p className="mt-1 text-[9px] leading-relaxed text-muted">{validation.ok ? 'Every required document, reference and renderer dependency resolved. The ZIP can be imported and the standalone renderer can run in OBS.' : 'No success is reported while required files or references fail. Use repair to rebuild missing built-ins and motion, then validate again.'}</p>
              </div>
              <div className="mt-2 space-y-1 text-[8.5px] text-muted">
                <div className="flex justify-between"><span>Errors</span><span className="text-paper">{validation.errors.length}</span></div>
                <div className="flex justify-between"><span>Warnings</span><span className="text-paper">{validation.warnings.length}</span></div>
                <div className="flex justify-between"><span>Checks</span><span className="text-paper">{checks.filter((check) => check.ok).length} / {checks.length || '—'}</span></div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-between gap-2">
        <Button variant="outline" onClick={onBack} icon={<ArrowLeft className="h-3.5 w-3.5" />}>Back to motion</Button>
        <Button variant="primary" onClick={onContinue} disabled={!validation?.ok} icon={<ArrowRight className="h-3.5 w-3.5" />}>Open in studio</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 7 — studio                                                     */
/* ------------------------------------------------------------------ */

function StudioStep({ theme, referenceKinds, onOpen, onBack, onContinue }: { theme: Theme; referenceKinds: Set<GraphicKey>; onOpen: (key?: string) => void; onBack: () => void; onContinue: () => void }) {
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={7}
        title="The theme is live in Design Studio"
        subtitle="Open any graphic, select individual layers, change shapes or text, and save. The package generator reads the same theme document, so edits cannot drift."
        right={<Badge tone="ok"><PenTool className="h-2.5 w-2.5" /> Single source of truth</Badge>}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <button onClick={() => onOpen()} className="rounded-[7px] border border-select/30 bg-select/5 p-3 text-left transition-colors hover:border-select/60">
          <PenTool className="h-4 w-4 text-select" />
          <p className="mt-1.5 text-[11px] font-medium text-paper">Open primary graphic</p>
          <p className="text-[9px] text-muted">Edit the reconstructed layout first</p>
        </button>
        <button onClick={() => onOpen('scoreboard')} className="rounded-[7px] border border-ink-700 bg-ink-850 p-3 text-left transition-colors hover:border-ink-600">
          <Layers className="h-4 w-4 text-accent" />
          <p className="mt-1.5 text-[11px] font-medium text-paper">Open scoreboard</p>
          <p className="text-[9px] text-muted">Main on-air component</p>
        </button>
        <button onClick={() => onOpen('event-six')} className="rounded-[7px] border border-ink-700 bg-ink-850 p-3 text-left transition-colors hover:border-ink-600">
          <Sparkles className="h-4 w-4 text-[#92400e]" />
          <p className="mt-1.5 text-[11px] font-medium text-paper">Open event graphic</p>
          <p className="text-[9px] text-muted">Check the motion language</p>
        </button>
      </div>
      <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
        <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">All generated graphics</p>
          <span className="text-[9px] text-muted">Click to edit</span>
        </div>
        <div className="grid gap-px bg-ink-700 sm:grid-cols-2 lg:grid-cols-3">
          {theme.graphics.map((graphic) => (
            <button key={graphic.key} onClick={() => onOpen(graphic.key)} className="flex items-center gap-2 bg-ink-850 px-2.5 py-2 text-left transition-colors hover:bg-ink-800">
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', referenceKinds.has(graphic.key as GraphicKey) ? 'bg-select' : 'bg-ink-500')} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-medium text-paper">{graphic.name}</span>
                <span className="block text-[8px] text-muted">{graphic.elements.length} layers · {graphic.animations.length} tracks</span>
              </span>
              <ChevronRight className="h-3 w-3 shrink-0 text-muted" />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border border-ink-700 bg-ink-850 p-3">
        <p className="max-w-[520px] text-[9.5px] leading-relaxed text-muted">Need to correct text, add a missing layer or redraw a curve? Use the studio. Changes autosave to this theme; re-run validation before exporting if you change structure.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack} icon={<ArrowLeft className="h-3.5 w-3.5" />}>Back</Button>
          <Button variant="primary" onClick={onContinue} icon={<ArrowRight className="h-3.5 w-3.5" />}>Continue to export</Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 8 — export                                                     */
/* ------------------------------------------------------------------ */

function ExportStep({
  theme,
  packageResult,
  validation,
  exported,
  busy,
  onExport,
  onValidate,
  onStudio,
  onPackages,
  onNew,
}: {
  theme: Theme;
  packageResult: ExportResult | null;
  validation: ExportResult['validation'] | null;
  exported: boolean;
  busy: string | null;
  onExport: () => void;
  onValidate: () => void;
  onStudio: () => void;
  onPackages: () => void;
  onNew: () => void;
}) {
  return (
    <div className="space-y-4">
      <HeaderPanel
        step={8}
        title="Export the complete package"
        subtitle="The ZIP contains real theme and graphic documents, animation tracks, component trees, bundled assets, sample data, README and a standalone OBS renderer."
        right={<Badge tone={exported ? 'ok' : 'cyan'}>{exported ? 'Downloaded' : 'Ready to export'}</Badge>}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <div className="overflow-hidden rounded-[7px] border border-ink-700 bg-ink-850">
          <div className="border-b border-ink-700 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Package checkpoint</p>
          </div>
          <div className="p-3">
            <div className="rounded-[5px] border border-ink-700 bg-ink-900/60 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-ink-600 bg-ink-850 text-accent"><Package className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-paper">{packageResult?.filename ?? `${theme.slug}-${theme.version}.zip`}</p>
                  <p className="text-[9px] text-muted">{theme.name} · v{theme.version} · {theme.license}</p>
                </div>
                {packageResult && <span className="font-mono text-[10px] text-muted">{(packageResult.size / 1024 / 1024).toFixed(2)} MB</span>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <RailMetric label="Graphics" value={String(theme.graphics.length)} />
                <RailMetric label="Tracks" value={String(theme.graphics.reduce((n, graphic) => n + graphic.animations.length, 0))} />
                <RailMetric label="Checks" value={validation ? `${validation.checks?.filter((check) => check.ok).length ?? 0}/${validation.checks?.length ?? 0}` : '—'} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {!validation && <Button size="md" variant="outline" onClick={onValidate} loading={Boolean(busy)} icon={<ShieldCheck className="h-4 w-4" />}>Validate</Button>}
              <Button size="md" variant="primary" onClick={onExport} loading={Boolean(busy)} icon={<Download className="h-4 w-4" />}>{exported ? 'Download again' : 'Download ZIP'}</Button>
              <Button size="md" variant="outline" onClick={onStudio} icon={<PenTool className="h-4 w-4" />}>Open studio</Button>
              <Button size="md" variant="outline" onClick={onPackages} icon={<ExternalLink className="h-4 w-4" />}>Package manager</Button>
            </div>
          </div>
        </div>
        <div className="rounded-[7px] border border-ink-700 bg-ink-850 p-3">
          <div className="flex items-center gap-1.5">
            <ScanLine className="h-3.5 w-3.5 text-select" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">OBS browser source</p>
          </div>
          <ol className="mt-2 space-y-1.5 text-[9.5px] leading-relaxed text-muted">
            <li><span className="text-paper">1.</span> Unzip the package and serve the folder over HTTP.</li>
            <li><span className="text-paper">2.</span> Add a Browser Source at <span className="font-mono text-paper">1920 × 1080</span>.</li>
            <li><span className="text-paper">3.</span> Open <span className="font-mono text-paper">renderer/index.html?graphic=scoreboard</span>.</li>
            <li><span className="text-paper">4.</span> Keep the background transparent and above your camera.</li>
            <li><span className="text-paper">5.</span> Use <span className="font-mono text-paper">?graphic=event-six</span> for the event layer.</li>
          </ol>
          <div className="mt-3 rounded-[4px] border border-ink-700 bg-ink-900/50 p-2 font-mono text-[8.5px] leading-relaxed text-muted">
            cricket-theme-package/<br />
            ├─ manifest.json · theme.json<br />
            ├─ preview/cover.svg<br />
            ├─ graphics/ · 19 documents<br />
            ├─ animations/ · components/<br />
            ├─ assets/ · data/sample-match.json<br />
            └─ renderer/ · README.md
          </div>
          <div className="mt-3 flex items-center gap-1.5">
            <Button size="xs" variant="ghost" onClick={onNew} icon={<Plus className="h-3 w-3" />}>Start another study</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

function HeaderPanel({ step, title, subtitle, right }: { step: number; title: string; subtitle: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-[7px] border border-ink-700 bg-ink-850 p-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-select/30 bg-select/10 text-[10px] font-semibold text-select">{step}</span>
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-paper">{title}</h2>
          <p className="mt-0.5 max-w-[760px] text-[10px] leading-relaxed text-muted">{subtitle}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

function RailCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[7px] border border-ink-700 bg-ink-850 p-2.5">
      <div className="flex items-center gap-1.5 border-b border-ink-800 pb-1.5">
        {icon}
        <h2 className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">{title}</h2>
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function RailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[3px] border border-ink-700 bg-ink-900/50 px-1.5 py-1">
      <p className="text-[7.5px] uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className="font-cond text-[16px] font-semibold leading-none tabular-nums text-paper">{value}</p>
    </div>
  );
}

function MetricCard({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  return (
    <div className="rounded-[6px] border border-ink-700 bg-ink-850 px-2.5 py-2">
      <p className="text-[8px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-0.5 font-cond text-[24px] font-semibold leading-none tabular-nums text-paper">{value}</p>
      <p className="mt-0.5 text-[8px] text-muted">{detail}</p>
    </div>
  );
}
