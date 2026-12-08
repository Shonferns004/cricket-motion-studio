import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Folder,
  FolderOpen,
  History,
  Package,
  PenTool,
  Plus,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { Theme } from '@/domain/types';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { designView } from '@/domain/preview';
import { buildManifest, validateTheme, type ValidationIssue, type ValidationResult } from '@/domain/packageSchema';
import { buildThemePackage, importThemePackage, type ImportResult } from '@/lib/packageIO';
import { downloadBlob } from '@/lib/utils';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import {
  Badge,
  Button,
  CopyButton,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
  toast,
} from '@/components/ui';
import { cn, formatDate, relativeTime } from '@/lib/utils';

function IssueRow({ issue }: { issue: ValidationIssue }) {
  const Icon = issue.level === 'error' ? XCircle : issue.level === 'warning' ? AlertTriangle : CheckCircle2;
  return (
    <div className="flex items-start gap-1.5 py-0.5">
      <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', issue.level === 'error' ? 'text-[#b42318]' : issue.level === 'warning' ? 'text-[#92400e]' : 'text-ok')} />
      <div className="min-w-0">
        <p className="text-[9.5px] leading-snug text-paper/85">{issue.message}</p>
        <p className="text-[8px] uppercase tracking-[0.06em] text-muted">{issue.code}{issue.path ? ` · ${issue.path}` : ''}</p>
      </div>
    </div>
  );
}

export function PackagesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const themes = data?.themes ?? [];
  const [themeId, setThemeId] = useState('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewGraphic, setPreviewGraphic] = useState('scoreboard');
  const [importOpen, setImportOpen] = useState(searchParams.get('import') === '1');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [version, setVersion] = useState('');
  const [notes, setNotes] = useState('Release snapshot');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!themeId && themes.length) setThemeId(searchParams.get('theme') ?? themes[0].id);
    if (themeId && !themes.some((t) => t.id === themeId) && themes.length) setThemeId(themes[0].id);
  }, [themes, themeId, searchParams]);

  const theme = themes.find((t) => t.id === themeId) ?? themes[0];
  const match = theme ? defaultMatchForTheme(theme.id, data?.matches) : undefined;
  const view = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const packageAssets = useMemo(() => {
    const set = new Set<string>();
    if (!theme) return 0;
    const grab = (value: unknown) => {
      if (typeof value === 'string') {
        if (value.startsWith('data:image/')) set.add(value);
        return;
      }
      if (value && typeof value === 'object') Object.values(value as Record<string, unknown>).forEach(grab);
    };
    theme.graphics.forEach((g) => g.elements.forEach((e) => { if (e.src) grab(e.src); }));
    grab(view);
    return set.size;
  }, [theme, view]);
  const manifest = theme && match ? buildManifest(theme, match) : null;
  const versions = data?.versions.filter((v) => v.themeId === theme?.id) ?? [];
  const recentExports = data?.exports.filter((e) => !theme || e.themeId === theme.id) ?? [];

  useEffect(() => {
    if (theme) {
      setValidation(validateTheme(theme));
      setVersion(theme.version);
    }
  }, [theme?.id]);

  const doValidate = async () => {
    if (!theme || !match) return;
    setValidating(true);
    try {
      const result = await buildThemePackage(theme, match);
      setValidation(result.validation);
      const checks = result.validation.checks ?? [];
      toast(
        result.validation.ok ? 'Package valid' : 'Validation found errors',
        result.validation.ok
          ? `${theme.graphics.length} graphics · ${checks.filter((check) => check.ok).length}/${checks.length} archive checks passed.`
          : `${result.validation.errors.length} errors need attention.`,
        result.validation.ok ? 'ok' : 'error',
      );
    } catch (err) {
      toast('Validation failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setValidating(false);
    }
  };

  const doExport = async () => {
    if (!theme || !match) return;
    setExporting(true);
    try {
      const result = await buildThemePackage(theme, match);
      setValidation(result.validation);
      if (!result.validation.ok) {
        toast('Export blocked', result.validation.errors[0]?.message ?? 'The package has validation errors.', 'error');
        return;
      }
      downloadBlob(result.blob, result.filename);
      await api.createExport({ themeId: theme.id, themeName: theme.name, version: theme.version, filename: result.filename, size: `${(result.size / 1024 / 1024).toFixed(2)} MB` });
      await invalidate();
      toast('Package exported', `${result.filename} · ${(result.size / 1024 / 1024).toFixed(2)} MB`, 'ok');
    } catch (err) {
      toast('Export failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setExporting(false);
    }
  };

  const saveVersion = async () => {
    if (!theme) return;
    try {
      await api.createVersion(theme.id, { version, notes });
      await invalidate();
      toast('Version saved', `${theme.name} v${version}`, 'ok');
    } catch (err) {
      toast('Version failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const handleFile = async (file: File) => {
    setImporting(true);
    try {
      const result = await importThemePackage(file);
      setImportResult(result);
    } catch (err) {
      toast('Import failed', err instanceof Error ? err.message : 'The ZIP could not be read.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const addImported = async () => {
    if (!importResult?.theme) return;
    const imported: Theme = {
      ...importResult.theme,
      id: `theme-${Date.now()}`,
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };
    try {
      const saved = await api.createTheme(imported);
      await invalidate();
      setImportOpen(false);
      setImportResult(null);
      setThemeId(saved.id);
      toast('Package added', `${saved.name} imported with ${saved.graphics.length} graphics.`, 'ok');
    } catch (err) {
      toast('Import failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const previewStage = theme?.graphics.find((g) => g.key === previewGraphic) ?? theme?.graphics[0];

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Package Manager</h1>
          <p className="mt-1.5 text-[11.5px] text-muted">Version, validate and export complete cricket theme packages. ZIPs render independently of the studio.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="md" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => setImportOpen(true)}>Import ZIP</Button>
          <Button size="md" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => navigate('/marketplace')}>Marketplace</Button>
          <Button size="md" variant="primary" icon={<Download className="h-4 w-4" />} onClick={() => void doExport()} loading={exporting} disabled={!theme}>Export package</Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Packages</span>
            <span className="text-[9px] text-muted">{themes.length}</span>
          </div>
          <div className="space-y-1">
            {themes.map((t) => (
              <button
                key={t.id}
                onClick={() => setThemeId(t.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[5px] border p-2 text-left transition-colors',
                  t.id === theme?.id ? 'border-accent/40 bg-accent/5' : 'border-ink-700 bg-ink-850 hover:border-ink-600',
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-ink-600 bg-ink-900" style={{ color: t.coverColor }}>
                  <Archive className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium text-paper">{t.name}</span>
                  <span className="block text-[8.5px] text-muted">v{t.version} · {t.graphics.length} graphics</span>
                </span>
                {t.status === 'published' ? <Badge tone="ok">live</Badge> : <Badge>draft</Badge>}
              </button>
            ))}
          </div>
          <div className="rounded-[6px] border border-ink-700 bg-ink-850 p-2.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-ok" />
              <span className="text-[10px] font-medium text-paper">Format</span>
            </div>
            <p className="mt-1 font-mono text-[9px] text-muted">cricket-theme-package</p>
            <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted"><span>Manifest schema</span><span className="text-paper">1.0</span></div>
            <div className="flex items-center justify-between text-[9px] text-muted"><span>Min studio</span><span className="text-paper">1.0.0</span></div>
            <div className="flex items-center justify-between text-[9px] text-muted"><span>Canvas</span><span className="text-paper">1920×1080</span></div>
          </div>
        </aside>

        {!theme ? (
          <EmptyState icon={<Package className="h-6 w-6" />} title="No packages yet" description="Create a theme first, or import a theme package ZIP." />
        ) : (
          <div className="min-w-0 space-y-4">
            <section className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
              <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-3 py-2">
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-semibold text-paper">{theme.name}</h2>
                  <p className="text-[9px] text-muted">v{theme.version} · {theme.author} · {theme.license} · updated {relativeTime(theme.updatedAt)}</p>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button size="xs" variant="outline" icon={<PenTool className="h-3 w-3" />} onClick={() => navigate(`/studio/${theme.id}`)}>Edit</Button>
                  <Button size="xs" variant="outline" icon={<Check className="h-3 w-3" />} onClick={() => void doValidate()} loading={validating}>Validate</Button>
                  <Button size="xs" variant="primary" icon={<Download className="h-3 w-3" />} onClick={() => void doExport()} loading={exporting}>Export ZIP</Button>
                </div>
              </div>
              <div className="grid gap-0 lg:grid-cols-[1.25fr_1fr]">
                <div className="border-b border-ink-700 p-3 lg:border-b-0 lg:border-r">
                  <div className="relative aspect-video overflow-hidden rounded-[4px] border border-ink-700">
                    <BroadcastBackdrop />
                    {theme.graphics.find((g) => g.key === 'scoreboard') && (
                      <ScaledStage graphic={theme.graphics.find((g) => g.key === 'scoreboard')!} data={view} playing loop={false} mode="preview" className="absolute inset-0" />
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Button size="xs" variant="outline" icon={<ExternalLink className="h-3 w-3" />} onClick={() => setPreviewOpen(true)}>Preview complete package</Button>
                    <Button size="xs" variant="ghost" icon={<ExternalLink className="h-3 w-3" />} onClick={() => window.open(`/output/${theme.id}`, '_blank')}>Open output</Button>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-1">
                    {[
                      ['Graphics', theme.graphics.length],
                      ['Layers', theme.graphics.reduce((n, g) => n + g.elements.length, 0)],
                      ['Tracks', theme.graphics.reduce((n, g) => n + g.animations.length, 0)],
                      ['Assets', packageAssets],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="rounded-[3px] border border-ink-700 bg-ink-900/50 px-1.5 py-1">
                        <p className="text-[7.5px] uppercase tracking-[0.07em] text-muted">{label}</p>
                        <p className="font-cond text-[18px] font-semibold leading-none tabular-nums text-paper">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Validation</span>
                    <Badge tone={validation?.ok ? 'ok' : 'live'}>{validation?.ok ? 'Ready' : `${validation?.errors.length ?? 0} errors`}</Badge>
                  </div>
                  <div className="mt-1.5 max-h-[220px] overflow-y-auto pr-1">
                    {validation?.checks?.length ? (
                      <div className="mb-1.5 space-y-0.5 border-b border-ink-800 pb-1.5">
                        {validation.checks.map((check) => (
                          <div key={check.id} className="flex items-start gap-1.5 py-0.5">
                            {check.ok ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-ok" /> : <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-live" />}
                            <div className="min-w-0">
                              <p className="text-[9px] leading-snug text-paper/85">{check.label}</p>
                              <p className="text-[8px] leading-snug text-muted">{check.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {validation ? [...validation.errors, ...validation.warnings, ...validation.info].map((issue, i) => <IssueRow key={i} issue={issue} />) : <p className="text-[10px] text-muted">Not validated.</p>}
                  </div>
                  <div className="mt-2 border-t border-ink-700 pt-2">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.09em] text-muted">Version</span>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Input value={version} onChange={(e) => setVersion(e.target.value)} className="h-7 w-[78px] font-mono text-[10px]" />
                      <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-7 flex-1 text-[10px]" placeholder="Release notes" />
                      <Button size="xs" variant="outline" onClick={() => void saveVersion()}>Snapshot</Button>
                    </div>
                    <div className="mt-1.5 max-h-[74px] space-y-0.5 overflow-y-auto">
                      {versions.slice(0, 4).map((v) => (
                        <div key={v.id} className="flex items-center gap-2 text-[8.5px]">
                          <span className="font-mono text-select">v{v.version}</span>
                          <span className="min-w-0 flex-1 truncate text-muted">{v.notes}</span>
                          <span className="text-muted">{formatDate(v.createdAt)}</span>
                        </div>
                      ))}
                      {versions.length === 0 && <p className="text-[8.5px] text-muted">No snapshots yet.</p>}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              <section className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
                <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <FolderOpen className="h-3.5 w-3.5 text-accent" />
                    <h2 className="text-[11px] font-semibold text-paper">Package contents</h2>
                  </div>
                  <span className="text-[8.5px] text-muted">{manifest?.components.length ?? 0} components</span>
                </div>
                <div className="max-h-[300px] overflow-y-auto px-2 py-1.5 font-mono text-[9px]">
                  {[
                    ['manifest.json', 'Package identity, license, components'],
                    ['theme.json', 'Complete theme document'],
                    ['preview/cover.svg', 'Generated cover artwork'],
                    ['graphics/', `${theme.graphics.length} graphic documents`],
                    ...theme.graphics.slice(0, 6).map((g) => [`graphics/${g.key}/`, `${g.elements.length} layers · ${g.animations.length} tracks`]),
                    ['animations/animations.json', 'Keyframe tracks'],
                    ['components/components.json', 'Editable element trees'],
                    ['assets/images/', 'Crests, portraits, backgrounds'],
                    ['data/sample-match.json', 'Synthetic match dataset'],
                    ['renderer/index.html', 'Standalone broadcast renderer'],
                    ['README.md', 'Usage, data contract, license'],
                  ].map(([path, detail], i) => (
                    <div key={i} className="flex items-center gap-2 border-b border-ink-800/60 py-1 last:border-0">
                      <FileJson className="h-3 w-3 shrink-0 text-muted" />
                      <span className="w-[220px] shrink-0 truncate text-paper/80">{path}</span>
                      <span className="truncate text-[8.5px] text-muted">{detail}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
                <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-select" />
                    <h2 className="text-[11px] font-semibold text-paper">Export history</h2>
                  </div>
                  <span className="text-[8.5px] text-muted">{recentExports.length}</span>
                </div>
                <div className="divide-y divide-ink-800">
                  {recentExports.slice(0, 8).map((e) => (
                    <div key={e.id} className="flex items-center gap-2 px-3 py-1.5">
                      <Download className="h-3 w-3 text-muted" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[9.5px] text-paper">{e.filename}</p>
                        <p className="text-[8px] text-muted">{e.themeName} · v{e.version}</p>
                      </div>
                      <span className="text-[8.5px] text-muted">{e.size}</span>
                      <span className="text-[8px] text-muted">{formatDate(e.createdAt)}</span>
                    </div>
                  ))}
                  {recentExports.length === 0 && <p className="px-3 py-4 text-[9.5px] text-muted">No exports recorded yet.</p>}
                </div>
              </section>
            </div>

            <section className="rounded-[8px] border border-ink-700 bg-ink-850">
              <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <FileJson className="h-3.5 w-3.5 text-ok" />
                  <h2 className="text-[11px] font-semibold text-paper">Manifest preview</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <CopyButton value={JSON.stringify(manifest, null, 2)} label="Copy manifest" />
                  <span className="font-mono text-[8.5px] text-muted">manifest.json</span>
                </div>
              </div>
              <pre className="max-h-[260px] overflow-auto p-3 font-mono text-[8.5px] leading-relaxed text-muted">{JSON.stringify(manifest, null, 2)}</pre>
            </section>

            <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-ink-700 bg-ink-850 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-medium text-paper">Publish this package</p>
                <p className="text-[9px] text-muted">List a validated theme on the marketplace. Payment integration is a documented boundary.</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate('/marketplace')}>Creator studio</Button>
              <Button size="sm" variant="primary" icon={<Package className="h-3.5 w-3.5" />} onClick={() => navigate(`/marketplace?theme=${theme.id}`)}>Publish listing</Button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Package preview"
        description={theme ? `${theme.name} · complete broadcast package` : ''}
        width="max-w-[1100px]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreviewOpen(false)}>Close</Button>
            {theme && <Button variant="primary" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void doExport()}>Export ZIP</Button>}
          </>
        }
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(theme?.graphics ?? []).map((g) => (
              <button
                key={g.key}
                onClick={() => setPreviewGraphic(g.key)}
                className={cn('rounded-[3px] border px-1.5 py-0.5 text-[9px]', previewGraphic === g.key ? 'border-accent/50 bg-accent/10 text-paper' : 'border-ink-700 text-muted hover:text-paper')}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="relative aspect-video overflow-hidden rounded-[5px] border border-ink-700">
            <BroadcastBackdrop />
            {previewStage && <ScaledStage graphic={previewStage} data={designView(previewStage.key, view as Record<string, unknown>)} playing={false} loop={false} mode="preview" className="absolute inset-0" />}
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportResult(null);
        }}
        title="Import theme package"
        description="Import a ZIP exported from Cricket Motion Studio or a compatible cricket-theme-package."
        footer={
          <>
            <Button variant="ghost" onClick={() => { setImportOpen(false); setImportResult(null); }}>Cancel</Button>
            {importResult?.validation.ok && <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void addImported()}>Add to workspace</Button>}
          </>
        }
      >
        <div className="space-y-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-ink-600 bg-ink-900/50 py-8 text-muted transition-colors hover:border-select/40 hover:text-paper"
          >
            <Upload className="h-5 w-5" />
            <span className="text-[11.5px] font-medium">{importing ? 'Reading package…' : 'Choose a .zip theme package'}</span>
            <span className="text-[9px] text-muted">Validated against manifest schema 1.0</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />
          {importResult && (
            <div className="rounded-[5px] border border-ink-700 bg-ink-850 p-2.5">
              <div className="flex items-center gap-2">
                {importResult.validation.ok ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <XCircle className="h-4 w-4 text-live" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-paper">{importResult.theme.name ?? 'Unnamed package'} <span className="font-normal text-muted">v{importResult.theme.version ?? '—'}</span></p>
                  <p className="text-[9px] text-muted">{importResult.fileCount} files · {importResult.theme.graphics?.length ?? 0} graphics · {importResult.theme.license ?? 'no license'}</p>
                </div>
              </div>
              <div className="mt-1.5 max-h-[150px] overflow-y-auto">
                {[...importResult.validation.errors, ...importResult.validation.warnings, ...importResult.validation.info].slice(0, 8).map((issue, i) => <IssueRow key={i} issue={issue} />)}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
