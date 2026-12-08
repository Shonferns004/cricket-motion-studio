import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Laptop,
  MonitorPlay,
  RotateCcw,
  Save,
  Server,
  Settings as SettingsIcon,
  Shield,
  Terminal,
  Wifi,
} from 'lucide-react';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { Button, CopyButton, Field, Input, Modal, Section, Select, Switch, toast, Badge } from '@/components/ui';
import { getSocket } from '@/lib/socket';
import { realtime } from '@/lib/realtime';
import { cn } from '@/lib/utils';

const SHORTCUTS = [
  ['Ctrl K', 'Command palette'],
  ['V / H', 'Select / hand tool'],
  ['Space + drag', 'Pan canvas'],
  ['Ctrl wheel', 'Zoom canvas'],
  ['Ctrl Z / Shift Z', 'Undo / redo'],
  ['Ctrl D', 'Duplicate selection'],
  ['Ctrl G / Ctrl Shift G', 'Group / ungroup'],
  ['Ctrl C / V', 'Copy / paste layers'],
  ['Ctrl Alt C / V', 'Copy / paste style'],
  ['K', 'Play / pause motion'],
  ['[ / ]', 'Send layer backward / forward'],
  ['Arrows', 'Nudge 1px · Shift 10px'],
  ['Delete', 'Delete selection'],
  ['Ctrl S', 'Save project'],
];

export function SettingsPage() {
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [supabase, setSupabase] = useState<Awaited<ReturnType<typeof api.supabaseStatus>> | null>(null);

  useEffect(() => {
    if (data?.settings) setSettings(data.settings);
  }, [data?.settings]);

  useEffect(() => {
    void api
      .supabaseStatus()
      .then(setSupabase)
      .catch(() => setSupabase(null));
  }, []);

  const set = (key: string, value: unknown) => setSettings((s) => ({ ...s, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      await api.updateSettings(settings);
      await invalidate();
      toast('Settings saved', 'Workspace defaults updated.', 'ok');
    } catch (err) {
      toast('Save failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    try {
      const result = await api.health();
      setHealth(result);
      const status = realtime.status;
      toast('Studio API healthy', `${String(result.storage)} · ${status.mode} ${status.state}`, 'ok');
    } catch (err) {
      toast('Health check failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const testSupabase = async () => {
    try {
      const result = await api.supabaseStatus();
      setSupabase(result);
      if (!result.configured) {
        toast('Supabase not configured', result.detail, 'error');
        return;
      }
      toast(
        result.connected ? 'Supabase connected' : 'Supabase unreachable',
        `${result.detail}${result.realtime ? ' · realtime enabled' : ' · add SUPABASE_ANON_KEY for realtime'}`,
        result.connected ? 'ok' : 'error',
      );
      await realtime.restart();
    } catch (err) {
      toast('Supabase check failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const reset = async () => {
    try {
      await api.reset();
      await invalidate();
      setResetOpen(false);
      toast('Demo data reset', 'Themes, matches and marketplace seeded again.', 'ok');
    } catch (err) {
      toast('Reset failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const origin = window.location.origin;
  const defaultTheme = (data?.themes ?? [])[0];

  return (
    <div className="mx-auto w-full max-w-[1180px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Settings</h1>
          <p className="mt-1.5 text-[11.5px] text-muted">Workspace defaults, broadcast output, data adapters and integration boundaries.</p>
        </div>
        <Button size="md" variant="primary" icon={<Save className="h-4 w-4" />} onClick={() => void save()} loading={saving}>Save settings</Button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <section className="rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="border-b border-ink-700 px-3 py-2">
              <h2 className="text-[12px] font-semibold text-paper">Workspace</h2>
              <p className="text-[9.5px] text-muted">How this studio identifies itself in packages and the marketplace.</p>
            </div>
            <div className="grid gap-2.5 p-3 sm:grid-cols-2">
              <Field label="Workspace name"><Input value={String(settings.workspaceName ?? '')} onChange={(e) => set('workspaceName', e.target.value)} /></Field>
              <Field label="Operator name"><Input value={String(settings.operatorName ?? '')} onChange={(e) => set('operatorName', e.target.value)} /></Field>
              <Field label="Default theme">
                <Select value={String(settings.defaultThemeId ?? defaultTheme?.id ?? '')} onChange={(e) => set('defaultThemeId', e.target.value)}>
                  {(data?.themes ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
              <Field label="Default output">
                <Select value={String(settings.defaultOutput ?? '1920x1080')} onChange={(e) => set('defaultOutput', e.target.value)}>
                  {['1920x1080', '1280x720', '3840x2160'].map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
            </div>
            <div className="space-y-2 border-t border-ink-700 px-3 py-2.5">
              <Switch checked={Boolean(settings.autosave ?? true)} onChange={(v) => set('autosave', v)} label="Autosave editor changes" description="Persist edits after a short pause. Manual save always available." />
              <Switch checked={Boolean(settings.showSafeAreas ?? true)} onChange={(v) => set('showSafeAreas', v)} label="Show broadcast safe areas by default" description="Action-safe 5% and title-safe 10% guides on every canvas." />
              <Switch checked={Boolean(settings.showGrid ?? true)} onChange={(v) => set('showGrid', v)} label="Show precision grid" description="Dot grid and alignment guides in the design studio." />
              <Switch checked={Boolean(settings.reducedMotion ?? false)} onChange={(v) => set('reducedMotion', v)} label="Reduce preview motion" description="Preview jumps to the final frame. Exported packages and live output are unaffected." />
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="border-b border-ink-700 px-3 py-2">
              <h2 className="text-[12px] font-semibold text-paper">Broadcast output</h2>
              <p className="text-[9.5px] text-muted">OBS Browser Source setup for the running workspace.</p>
            </div>
            <div className="space-y-2 p-3">
              <div className="rounded-[4px] border border-ink-700 bg-ink-900 p-2">
                <div className="flex items-center gap-2">
                  <MonitorPlay className="h-4 w-4 text-live" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] text-paper">Main output URL</p>
                    <p className="truncate font-mono text-[9px] text-select">{origin}/output/{defaultTheme?.slug ?? 'theme'}?graphic=scoreboard</p>
                  </div>
                  <CopyButton value={`${origin}/output/${defaultTheme?.slug ?? 'theme'}?graphic=scoreboard`} label="Copy" />
                </div>
              </div>
              <div className="grid gap-1.5 text-[9.5px] text-muted sm:grid-cols-2">
                <p><span className="text-paper">1.</span> Add a Browser Source in OBS.</p>
                <p><span className="text-paper">2.</span> Set width 1920, height 1080.</p>
                <p><span className="text-paper">3.</span> Paste the output URL above.</p>
                <p><span className="text-paper">4.</span> Leave the background transparent.</p>
                <p><span className="text-paper">5.</span> Check “Refresh when scene becomes active”.</p>
                <p><span className="text-paper">6.</span> Control cues from Match Control.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Separate scene mode">
                  <Input readOnly value="?scene=lower-third" className="font-mono text-[10px]" />
                </Field>
                <Field label="Debug overlay">
                  <Input readOnly value="?debug=1" className="font-mono text-[10px]" />
                </Field>
              </div>
              <p className="text-[9px] leading-relaxed text-muted">Append <code className="text-select">?scene=name</code> to isolate an output, then send commands with the same scene from your automation. Without a scene, all outputs for that theme respond.</p>
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="border-b border-ink-700 px-3 py-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[12px] font-semibold text-paper">External score adapter</h2>
                  <p className="text-[9.5px] text-muted">HTTP and Socket.IO boundaries for live scoring systems.</p>
                </div>
                <Badge tone="cyan">API 1.0</Badge>
              </div>
            </div>
            <div className="space-y-2 p-3">
              <div className="rounded-[4px] border border-ink-700 bg-ink-900 p-2 font-mono text-[9px] text-muted">
                <p><span className="text-accent">POST</span> /api/live/:matchId</p>
                <p className="mt-1 text-paper/70">{`{ "match": { "id": "match-1", ... }, "graphic": "event-six" }`}</p>
                <p className="mt-1"><span className="text-accent">POST</span> /api/graphics/command</p>
                <p className="text-paper/70">{`{ "themeId": "theme-1", "matchId": "match-1", "graphic": "event-six" }`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <CopyButton value={`curl -X POST ${origin}/api/live/${data?.matches[0]?.id ?? ':matchId'} -H "Content-Type: application/json" -d '{"graphic":"event-six"}'`} label="Copy curl" />
                <CopyButton value={`${origin.replace('http', 'ws')}/socket.io`} label="Copy socket URL" />
                <Button size="xs" variant="outline" icon={<Wifi className="h-3 w-3" />} onClick={() => {
                  const s = getSocket();
                  s.emit('presence:ping');
                  toast(s.connected ? 'Socket connected' : 'Socket reconnecting', s.connected ? 'The graphics bus is live.' : 'Start the API server on port 8787.', s.connected ? 'ok' : 'error');
                }}>Test socket</Button>
              </div>
              <p className="text-[9px] leading-relaxed text-muted">Socket events: <code className="text-select">match:push</code>, <code className="text-select">score:ball</code>, <code className="text-select">graphics:command</code>. REST persists and fans out over Socket.IO and Supabase Realtime; clients receive the same topics from either transport.</p>
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="border-b border-ink-700 px-3 py-2">
              <h2 className="text-[12px] font-semibold text-paper">Keyboard</h2>
              <p className="text-[9.5px] text-muted">The editor is keyboard complete for live operation.</p>
            </div>
            <div className="grid gap-x-6 gap-y-1 p-3 sm:grid-cols-2">
              {SHORTCUTS.map(([key, action]) => (
                <div key={key} className="flex items-center justify-between gap-2 border-b border-ink-800/60 py-1">
                  <span className="text-[9.5px] text-muted">{action}</span>
                  <kbd className="rounded-[3px] border border-ink-600 bg-ink-800 px-1.5 py-0.5 font-sans text-[8.5px] text-paper/70">{key}</kbd>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-3">
          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-ok" />
              <h2 className="text-[11.5px] font-semibold text-paper">Studio API</h2>
            </div>
            <div className="mt-2 space-y-1 text-[9.5px]">
              <div className="flex justify-between"><span className="text-muted">Status</span><span className="flex items-center gap-1 text-ok"><span className="h-1.5 w-1.5 rounded-full bg-ok" /> online</span></div>
              <div className="flex justify-between"><span className="text-muted">Origin</span><span className="font-mono text-[8.5px] text-paper/80">{origin}</span></div>
              <div className="flex justify-between"><span className="text-muted">Storage</span><span className="text-paper/80">{String(health?.storage ?? supabase?.storage ?? 'local-json')}</span></div>
              <div className="flex justify-between"><span className="text-muted">Database boundary</span><span className="text-paper/80">{String(health?.databaseDriver ?? 'local-json') === 'supabase' ? 'Supabase Postgres' : 'Prisma / PostgreSQL'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Realtime</span><span className="text-paper/80">{realtime.status.mode === 'supabase' ? 'Supabase Realtime' : 'Socket.IO'}</span></div>
            </div>
            <Button size="xs" variant="outline" className="mt-2 w-full" onClick={() => void test()} icon={<Activity className="h-3 w-3" />}>Run health check</Button>
            {health && (
              <pre className="mt-1.5 overflow-x-auto rounded-[3px] border border-ink-700 bg-ink-900 p-1.5 font-mono text-[8px] text-muted">{JSON.stringify(health, null, 2)}</pre>
            )}
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-select" />
              <h2 className="text-[11.5px] font-semibold text-paper">Supabase</h2>
              <Badge tone={supabase?.connected && supabase?.realtime ? 'ok' : supabase?.configured ? 'gold' : 'neutral'}>
                {supabase?.connected ? (supabase.realtime ? 'live' : 'db only') : supabase?.configured ? 'error' : 'off'}
              </Badge>
            </div>
            <div className="mt-2 space-y-1 text-[9.5px]">
              <div className="flex justify-between gap-2"><span className="text-muted">Project</span><span className="max-w-[190px] truncate font-mono text-[8.5px] text-paper/80">{supabase?.project ?? 'SUPABASE_URL'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Database</span><span className="text-paper/80">{supabase?.tables?.records ?? 'studio_records'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Realtime</span><span className="text-paper/80">{supabase?.tables?.events ?? 'studio_events'} → cms-studio</span></div>
              <div className="flex justify-between"><span className="text-muted">Browser subscription</span><span className="text-paper/80">{supabase?.realtime ? 'anon key' : 'missing anon key'}</span></div>
            </div>
            <p className="mt-1.5 text-[9px] leading-relaxed text-muted">
              {supabase?.configured
                ? supabase.detail
                : 'Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ANON_KEY to .env, then run supabase/schema.sql. The studio falls back to local JSON until then.'}
            </p>
            <Button size="xs" variant="outline" className="mt-2 w-full" onClick={() => void testSupabase()} icon={<Activity className="h-3 w-3" />}>
              Test Supabase + realtime
            </Button>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#b45309]" />
              <h2 className="text-[11.5px] font-semibold text-paper">Payments</h2>
            </div>
            <p className="mt-1 text-[9.5px] leading-relaxed text-muted">No payment provider is configured. Paid checkout returns a clear <code className="text-select">PAYMENT_PROVIDER_REQUIRED</code> error; evaluation licences are labelled.</p>
            <div className="mt-1.5 space-y-1 font-mono text-[8.5px] text-muted">
              <p>STRIPE_SECRET_KEY=</p>
              <p>STRIPE_WEBHOOK_SECRET=</p>
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-select" />
              <h2 className="text-[11.5px] font-semibold text-paper">Data</h2>
            </div>
            <p className="mt-1 text-[9px] leading-relaxed text-muted">The workspace persists to <code className="text-select">Supabase</code> when <code className="text-select">SUPABASE_URL</code> and the service role key are set, mirrored to <code className="text-select">server/data/studio.json</code> as an offline cache. Realtime events run through <code className="text-select">studio_events</code>.</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" icon={<Download className="h-3 w-3" />} onClick={() => {
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'cricket-motion-workspace.json';
                a.click();
                URL.revokeObjectURL(url);
              }}>Export workspace JSON</Button>
              <Button size="xs" variant="danger" icon={<RotateCcw className="h-3 w-3" />} onClick={() => setResetOpen(true)}>Reset demo</Button>
            </div>
          </section>

          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-muted" />
              <h2 className="text-[11.5px] font-semibold text-paper">About</h2>
            </div>
            <p className="mt-1 text-[9.5px] relative leading-relaxed text-muted">Cricket Motion Studio <span className="text-paper">v1.0.0</span></p>
            <p className="text-[9px] text-muted">Broadcast graphics studio · package format 1.0 · manifest schema 1.0</p>
          </section>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset workspace data"
        description="This replaces themes, matches, listings, purchases and assets with the seeded demo workspace."
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => void reset()} icon={<AlertTriangle className="h-3.5 w-3.5" />}>Reset everything</Button>
          </>
        }
      >
        <p className="text-[11px] leading-relaxed text-muted">Export any themes you want to keep first. This action rewrites the local JSON database.</p>
      </Modal>
    </div>
  );
}
