import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { adminClient, supabaseConfigured, supabaseEnv } from './supabase';
import { applyInvites, claimLegacyThemes, ensureProfile, hasInvite, LOCAL_USER, normalizeEmail, profileFor } from './collab';
import type { StudioProfile } from '../src/domain/types';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

/**
 * Accounts are on by default when Supabase is configured. Set STUDIO_AUTH=off
 * to run the single-operator local workspace while the team setup is tested.
 */
export function authRequired(): boolean {
  return supabaseConfigured() && process.env.STUDIO_AUTH !== 'off';
}

export function authConfig() {
  const env = supabaseEnv();
  const required = authRequired();
  const signup = process.env.STUDIO_SIGNUP === 'invite' ? 'invite' : 'open';
  const reason = !env.url
    ? 'SUPABASE_URL is not set'
    : !env.serviceKey
      ? 'SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) is not set'
      : !env.anonKey
        ? 'SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY) is not set — the browser cannot reach Supabase Auth'
        : !required
          ? 'STUDIO_AUTH is off'
          : null;
  return {
    required,
    url: env.url || null,
    anonKey: env.anonKey || null,
    signup,
    reason,
  };
}

const tokenCache = new Map<string, { user: AuthUser | null; at: number }>();
const TOKEN_CACHE_MS = 60_000;

export async function userForToken(token: string): Promise<AuthUser | null> {
  if (!token) return null;
  const cached = tokenCache.get(token);
  if (cached && Date.now() - cached.at < TOKEN_CACHE_MS) return cached.user;
  const client = adminClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    const user =
      !error && data.user
        ? {
            id: data.user.id,
            email: normalizeEmail(data.user.email),
            name: String((data.user.user_metadata as Record<string, unknown> | null)?.name ?? ''),
          }
        : null;
    tokenCache.set(token, { user, at: Date.now() });
    if (tokenCache.size > 400) {
      const cutoff = Date.now() - TOKEN_CACHE_MS;
      for (const [key, entry] of tokenCache) if (entry.at < cutoff) tokenCache.delete(key);
    }
    return user;
  } catch {
    return null;
  }
}

function bearer(req: Request): string {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export const requireUser: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  if (!authRequired()) {
    (req as AuthedRequest).user = LOCAL_USER;
    return next();
  }
  const token = bearer(req);
  if (!token) {
    return res.status(401).json({
      ok: false,
      error: { code: 'AUTH_REQUIRED', message: 'Sign in to open the studio.' },
    });
  }
  const user = await userForToken(token);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'AUTH_INVALID', message: 'Your session expired. Sign in again.' },
    });
  }
  (req as AuthedRequest).user = user;
  return next();
};

export function requestUser(req: Request): AuthUser | undefined {
  return (req as AuthedRequest).user;
}

export interface SyncResult {
  profile: StudioProfile;
  claimed: number;
  invited: number;
}

export function syncAccount(user: AuthUser): SyncResult {
  const profile = ensureProfile(user);
  const claimed = claimLegacyThemes(user);
  const invited = applyInvites(user);
  return { profile, claimed, invited };
}

export function localProfile(): StudioProfile {
  return (
    profileFor(LOCAL_USER) ?? {
      id: LOCAL_USER.id,
      email: LOCAL_USER.email,
      name: LOCAL_USER.name ?? 'Local operator',
      color: '#cf4324',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    }
  );
}

export interface RegisterResult {
  ok: boolean;
  message?: string;
  code?: string;
}

/**
 * Registration runs through the service role so a new teammate can sign in
 * immediately instead of waiting for a confirmation email. Restrict open
 * sign-ups with STUDIO_SIGNUP=invite when the studio is public.
 */
export async function registerUser(emailRaw: string, password: string, nameRaw: string): Promise<RegisterResult> {
  const email = normalizeEmail(emailRaw);
  const name = String(nameRaw ?? '').trim().slice(0, 80);
  if (!email || !email.includes('@') || email.length > 160) {
    return { ok: false, code: 'EMAIL_INVALID', message: 'Enter a valid email address.' };
  }
  if (typeof password !== 'string' || password.length < 6) {
    return { ok: false, code: 'PASSWORD_WEAK', message: 'Use at least 6 characters for the password.' };
  }
  if (process.env.STUDIO_SIGNUP === 'invite') {
    const ownerEmail = normalizeEmail(process.env.STUDIO_OWNER_EMAIL);
    if (!hasInvite(email) && (!ownerEmail || ownerEmail !== email)) {
      return {
        ok: false,
        code: 'INVITE_REQUIRED',
        message: 'Ask the studio owner to invite this email before creating an account.',
      };
    }
  }
  const client = adminClient();
  if (!client) {
    return { ok: false, code: 'AUTH_UNAVAILABLE', message: 'Supabase Auth is not configured.' };
  }
  const { error } = await client.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: name || email.split('@')[0] },
  });
  if (error) {
    const message = error.message.toLowerCase().includes('already')
      ? 'An account with this email already exists. Sign in instead.'
      : error.message;
    return { ok: false, code: 'REGISTER_FAILED', message };
  }
  return { ok: true };
}
