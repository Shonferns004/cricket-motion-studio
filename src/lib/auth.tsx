import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, ApiError, type AuthConfig } from './api';
import { getSupabase, resetRealtimeConfig } from './supabase';
import { setAccessToken } from './authToken';
import type { StudioProfile } from '@/domain/types';

export type AuthStatus = 'loading' | 'disabled' | 'signedOut' | 'signedIn';

/**
 * The Supabase config is cached for the session so Realtime does not refetch it
 * on every call. If the server was started (or its env fixed) after the tab
 * loaded, that cache can still say "disabled"; drop it once and retry.
 */
async function resolveAuthClient() {
  let client = await getSupabase();
  if (!client) {
    resetRealtimeConfig();
    client = await getSupabase();
  }
  return client;
}

interface AuthContextValue {
  status: AuthStatus;
  config: AuthConfig | null;
  session: Session | null;
  profile: StudioProfile | null;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StudioProfile | null>(null);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  const signingIn = useRef(false);

  const adoptSession = useCallback(async (next: Session | null) => {
    if (!mounted.current) return;
    if (!next) {
      setAccessToken(null);
      setSession(null);
      setProfile(null);
      setStatus('signedOut');
      return;
    }
    setAccessToken(next.access_token);
    setSession(next);
    try {
      const result = await api.syncProfile();
      if (!mounted.current) return;
      setProfile(result.profile);
      setError('');
      setStatus('signedIn');
    } catch (err) {
      if (!mounted.current) return;
      const message = err instanceof Error ? err.message : 'Could not open your studio profile.';
      setError(message);
      if (err instanceof ApiError && err.status === 401) {
        const client = await resolveAuthClient();
        await client?.auth.signOut();
      }
      setAccessToken(null);
      setProfile(null);
      setStatus('signedOut');
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      try {
        const nextConfig = await api.authConfig();
        if (cancelled || !mounted.current) return;
        setConfig(nextConfig);
        if (!nextConfig.required) {
          setStatus('disabled');
          return;
        }
        const client = await resolveAuthClient();
        if (!client) {
          setError(
            nextConfig.reason
              ? `Supabase Auth is not configured: ${nextConfig.reason}`
              : 'Supabase Auth is not reachable from this deployment. Check the public key.',
          );
          setStatus('signedOut');
          return;
        }
        const { data } = await client.auth.getSession();
        if (data.session) await adoptSession(data.session);
        else if (mounted.current) setStatus('signedOut');
        const subscription = client.auth.onAuthStateChange((_event, next) => {
          if (signingIn.current) return;
          void adoptSession(next);
        });
        unsubscribe = () => subscription.data.subscription.unsubscribe();
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not reach the studio API.');
        setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
      mounted.current = false;
      unsubscribe?.();
    };
  }, [adoptSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const client = await resolveAuthClient();
      if (!client) {
        throw new Error(
          'Supabase Auth is not configured. Set SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY) on the server, restart it, then reload this page.',
        );
      }
      signingIn.current = true;
      try {
        const { data, error: authError } = await client.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (authError) throw new Error(authError.message);
        await adoptSession(data.session);
      } finally {
        signingIn.current = false;
      }
    },
    [adoptSession],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      await api.register({ name, email, password });
      await signIn(email, password);
    },
    [signIn],
  );

  const signOut = useCallback(async () => {
    const client = await resolveAuthClient();
    await client?.auth.signOut();
    setAccessToken(null);
    setSession(null);
    setProfile(null);
    setStatus('signedOut');
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const result = await api.syncProfile();
      setProfile(result.profile);
    } catch {
      /* profile refresh is best-effort */
    }
  }, []);

  useEffect(() => {
    const onExpired = () => {
      void signOut();
    };
    window.addEventListener('studio:auth-expired', onExpired);
    return () => window.removeEventListener('studio:auth-expired', onExpired);
  }, [signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, config, session, profile, error, signIn, signUp, signOut, refreshProfile }),
    [status, config, session, profile, error, signIn, signUp, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function initialsOf(name: string | undefined, email?: string | null): string {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
