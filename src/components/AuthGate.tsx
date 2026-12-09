import { useState } from 'react';
import { ArrowRight, Eye, MonitorPlay, RadioTower, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import type { AuthConfig } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import { cn } from '@/lib/utils';

function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="12" fill="none" stroke="#cf4324" strokeWidth="1.6" />
      <path d="M10 5.5c4 5.5 4 15.5 0 21" fill="none" stroke="#cf4324" strokeWidth="1.2" strokeDasharray="2 2.4" opacity=".65" />
      <path d="M22 5.5c-4 5.5-4 15.5 0 21" fill="none" stroke="#141821" strokeWidth="1.2" opacity=".35" />
      <path d="M16 3.5v25" stroke="#141821" strokeWidth="1" opacity=".22" />
      <circle cx="16" cy="16" r="2.2" fill="#cf4324" />
    </svg>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</span>;
}

function AuthForm({ mode, config, onSwitch }: { mode: 'signin' | 'signup'; config: AuthConfig | null; onSwitch: () => void }) {
  const { signIn, signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') await signUp(name, email, password);
      else await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {mode === 'signup' && (
        <label className="flex flex-col gap-1.5">
          <FieldLabel>Name</FieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Fernandes" autoComplete="name" />
        </label>
      )}
      <label className="flex flex-col gap-1.5">
        <FieldLabel>Email</FieldLabel>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@studio.tv"
          autoComplete="email"
          required
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <FieldLabel>Password</FieldLabel>
        <div className="relative">
          <Input
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'signup' ? 'At least 6 characters' : '••••••••'}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            className="pr-10"
          />
          <button
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible((v) => !v)}
            className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[4px] text-muted transition-colors hover:bg-ink-800 hover:text-paper"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      </label>

      {mode === 'signup' && config?.signup === 'invite' && (
        <p className="rounded-[4px] border border-ink-700 bg-ink-900 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
          This studio is invite-only. Create the account with the email the owner invited.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-[4px] border border-live/30 bg-live/5 px-2.5 py-2 text-[11px] leading-relaxed text-live">
          {error}
        </p>
      )}

      <Button type="submit" variant="primary" size="md" loading={busy} className="mt-1 w-full">
        {mode === 'signup' ? 'Create account' : 'Sign in'}
        {!busy && <ArrowRight className="ml-1.5 h-3.5 w-3.5" />}
      </Button>

      <p className="mt-1 text-center text-[11px] text-muted">
        {mode === 'signup' ? 'Already have an account?' : 'New to this studio?'}{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-select hover:underline">
          {mode === 'signup' ? 'Sign in' : 'Create one'}
        </button>
      </p>
    </form>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, error, config } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');

  if (status === 'disabled') return <>{children}</>;
  if (status === 'signedIn') return <>{children}</>;

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-950 p-6 text-paper">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border border-muted/40 border-t-accent" />
            Opening the studio
          </div>
          <div className="mt-3 space-y-2">
            <div className="h-3 w-2/3 animate-pulse rounded-[2px] bg-ink-800" />
            <div className="h-24 animate-pulse rounded-[6px] border border-ink-700 bg-ink-850" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink-950 text-paper">
      <div className="mx-auto grid min-h-screen max-w-[1180px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="relative hidden flex-col justify-between border-r border-ink-700/80 px-12 py-10 lg:flex">
          <div className="flex items-center gap-2.5">
            <BrandMark size={26} />
            <span className="font-cond text-[15px] font-semibold uppercase tracking-[0.06em]">Cricket Motion</span>
            <span className="h-4 w-px bg-ink-700" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Team studio</span>
          </div>

          <div className="max-w-[430px]">
            <p className="font-cond text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">Shared workspace</p>
            <h1 className="mt-3 font-cond text-[52px] font-semibold leading-[0.92] tracking-[-0.02em] text-balance">
              Put the whole team in the room.
            </h1>
            <p className="mt-4 max-w-[38ch] text-[12.5px] leading-relaxed text-muted">
              Your themes stay yours. Invite a designer as an editor, or a producer as a viewer, and watch every change land live on the canvas.
            </p>

            <div className="mt-8 divide-y divide-ink-800 border-y border-ink-800">
              {[
                { icon: RadioTower, title: 'Live canvas', detail: 'Autosaves broadcast to every open editor and viewer.' },
                { icon: Users, title: 'Owner, editor, viewer', detail: 'Share one theme with the right level of control.' },
                { icon: MonitorPlay, title: 'Output stays on air', detail: 'OBS browser sources keep working from unlisted output links.' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3 py-3">
                  <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-[4px] border border-ink-700 bg-ink-900 text-select">
                    <item.icon className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-semibold text-paper">{item.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-ok" />
            Accounts and sessions run on Supabase Auth. Your studio data stays in your own database.
          </div>
        </section>

        <section className="flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-[380px]">
            <div className="mb-7 flex items-center gap-2.5 lg:hidden">
              <BrandMark size={24} />
              <span className="font-cond text-[14px] font-semibold uppercase tracking-[0.06em]">Cricket Motion</span>
            </div>

            <div className="rounded-[8px] border border-ink-700 bg-ink-850 p-6">
              <h2 className="font-cond text-[26px] font-semibold leading-none tracking-[-0.01em]">
                {mode === 'signup' ? 'Create your account.' : 'Sign in to the studio.'}
              </h2>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {mode === 'signup'
                  ? 'One account per person. Themes are shared deliberately, never by default.'
                  : 'Pick up your themes, shared edits and live output from any machine.'}
              </p>

              <div className="mt-5 grid grid-cols-2 border-b border-ink-700">
                {[
                  ['signin', 'Sign in'],
                  ['signup', 'Create account'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMode(id as 'signin' | 'signup')}
                    className={cn(
                      '-mb-px h-8 border-b-2 text-[11px] font-medium transition-colors',
                      mode === id ? 'border-accent text-paper' : 'border-transparent text-muted hover:text-paper',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                {config?.required && config.reason && !error && (
                  <p role="alert" className="mb-3 rounded-[4px] border border-[#b45309]/30 bg-[#b45309]/10 px-2.5 py-2 text-[11px] leading-relaxed text-[#8a6416]">
                    {config.reason}
                  </p>
                )}
                {error && (
                  <p role="alert" className="mb-3 rounded-[4px] border border-live/30 bg-live/5 px-2.5 py-2 text-[11px] leading-relaxed text-live">
                    {error}
                  </p>
                )}
                <AuthForm mode={mode} config={config} onSwitch={() => setMode(mode === 'signin' ? 'signup' : 'signin')} />
              </div>
            </div>

            <p className="mt-4 text-center text-[10px] leading-relaxed text-muted">
              {config?.signup === 'invite'
                ? 'Invite-only studio · ask the owner to add your email first.'
                : 'Open sign-up · ask the owner for an invite if you need one.'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
