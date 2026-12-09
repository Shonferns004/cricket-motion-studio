import type {
  AssetRecord,
  EntityPalette,
  Graphic,
  LicenseRecord,
  Listing,
  MatchState,
  Purchase,
  ReconstructionSession,
  ReferenceAnalysis,
  ReferenceImageRecord,
  Review,
  StudioDB,
  StudioProfile,
  Theme,
  ThemeAccess,
  ThemeMemberRole,
  ThemeVersion,
  UserTemplate,
  VisionInsight,
} from '@/domain/types';
import { getAccessToken } from './authToken';

export class ApiError extends Error {
  code: string;
  status: number;
  detail?: unknown;
  constructor(message: string, code: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    /* empty */
  }
  const envelope = payload as { ok?: boolean; data?: T; error?: { code: string; message: string; detail?: unknown } } | null;
  if (response.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('studio:auth-expired'));
  }
  if (!response.ok || envelope?.ok === false) {
    throw new ApiError(
      envelope?.error?.message ?? `Request failed (${response.status})`,
      envelope?.error?.code ?? 'REQUEST_FAILED',
      response.status,
      envelope?.error?.detail,
    );
  }
  return (envelope?.data ?? payload) as T;
}

export interface AuthConfig {
  required: boolean;
  url: string | null;
  anonKey: string | null;
  signup: 'open' | 'invite';
  reason: string | null;
}

export interface BootstrapData {
  themes: Theme[];
  themeAccess: Record<string, ThemeAccess>;
  me?: StudioProfile | null;
  listings: Listing[];
  reviews: Review[];
  purchases: Purchase[];
  licenses: LicenseRecord[];
  matches: MatchState[];
  assets: AssetRecord[];
  exports: StudioDB['exports'];
  versions: ThemeVersion[];
  templates: UserTemplate[];
  settings: Record<string, unknown>;
}

export interface OutputBootstrap {
  theme: Theme;
  matches: MatchState[];
  settings: Record<string, unknown>;
}

export interface ThemeRoster {
  owner: { id: string; name: string; email: string; color: string } | null;
  members: Array<{ id: string; userId: string; name: string; email: string; role: ThemeMemberRole; color: string }>;
  invites: Array<{ id: string; email: string; role: ThemeMemberRole; createdAt: string }>;
}

export interface ListingWithTheme extends Listing {
  theme: Theme | null;
  reviews: Review[];
}

export const api = {
  authConfig: () => request<AuthConfig>('/api/auth/config'),
  register: (body: { email: string; password: string; name: string }) =>
    request<{ created: true }>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  syncProfile: () =>
    request<{ profile: StudioProfile; claimed: number; invited: number }>('/api/auth/sync', { method: 'POST' }),
  me: () => request<{ profile: StudioProfile; access: Record<string, ThemeAccess> }>('/api/auth/me'),
  bootstrap: () => request<BootstrapData>('/api/bootstrap'),
  outputBootstrap: (ref?: string) =>
    request<OutputBootstrap>(`/api/output/bootstrap${ref ? `/${encodeURIComponent(ref)}` : ''}`),
  outputTheme: (id: string) => request<Theme>(`/api/output/theme/${encodeURIComponent(id)}`),
  health: () => request<Record<string, unknown>>('/api/health'),
  realtimeConfig: () =>
    request<{
      enabled: boolean;
      url: string | null;
      anonKey: string | null;
      table: string;
      channel: string;
      fallback: string;
      reason?: string;
    }>('/api/realtime/config'),
  supabaseStatus: () =>
    request<{
      configured: boolean;
      connected?: boolean;
      detail: string;
      project?: string;
      storage?: string;
      realtime?: boolean;
      tables?: { records: string; events: string };
    }>('/api/supabase/status'),
  graphicsCommand: (payload: {
    themeId: string;
    matchId?: string;
    graphic: string;
    event?: unknown;
    scene?: string;
    nonce?: number;
    source?: string;
  }) => request<{ sent: true }>('/api/graphics/command', { method: 'POST', body: JSON.stringify(payload) }),
  themes: () => request<Theme[]>('/api/themes'),
  theme: (id: string) => request<Theme>(`/api/themes/${id}`),
  createTheme: (body: Partial<Theme> & { presetArchetype?: Theme['archetype']; fresh?: boolean }) =>
    request<Theme>('/api/themes', { method: 'POST', body: JSON.stringify(body) }),
  updateTheme: (id: string, body: Partial<Theme> & { patchGraphics?: Theme['graphics']; removeGraphics?: string[] }) =>
    request<Theme>(`/api/themes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTheme: (id: string) => request<{ deleted: true }>(`/api/themes/${id}`, { method: 'DELETE' }),
  duplicateTheme: (id: string, name?: string) =>
    request<Theme>(`/api/themes/${id}/duplicate`, { method: 'POST', body: JSON.stringify({ name }) }),
  versions: (id: string) => request<ThemeVersion[]>(`/api/themes/${id}/versions`),  createVersion: (id: string, body: { version?: string; notes?: string }) =>
    request<ThemeVersion>(`/api/themes/${id}/versions`, { method: 'POST', body: JSON.stringify(body) }),
  themeMembers: (id: string) => request<ThemeRoster>(`/api/themes/${id}/members`),
  shareTheme: (id: string, email: string, role: ThemeMemberRole) =>
    request<{ ok: boolean; invited: boolean; email: string; role: ThemeMemberRole }>(`/api/themes/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),
  updateThemeMember: (id: string, userId: string, role: ThemeMemberRole) =>
    request<{ updated: true }>(`/api/themes/${id}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  removeThemeMember: (id: string, userId: string) =>
    request<{ removed: true }>(`/api/themes/${id}/members/${userId}`, { method: 'DELETE' }),
  removeThemeInvite: (id: string, inviteId: string) =>
    request<{ removed: true }>(`/api/themes/${id}/invites/${inviteId}`, { method: 'DELETE' }),
  listings: () => request<ListingWithTheme[]>('/api/listings'),
  createListing: (body: Record<string, unknown>) =>
    request<Listing>('/api/listings', { method: 'POST', body: JSON.stringify(body) }),
  updateListing: (id: string, body: Partial<Listing>) =>
    request<Listing>(`/api/listings/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  createReview: (id: string, body: { author: string; rating: number; body: string }) =>
    request<Review>(`/api/listings/${id}/reviews`, { method: 'POST', body: JSON.stringify(body) }),
  purchase: (listingId: string, mode?: 'demo', buyerName?: string) =>
    request<Purchase>('/api/purchases', { method: 'POST', body: JSON.stringify({ listingId, mode, buyerName }) }),
  matches: () => request<MatchState[]>('/api/matches'),
  saveMatch: (id: string, body: { match?: MatchState; graphic?: string; event?: unknown }) =>
    request<MatchState>(`/api/matches/${id}/state`, { method: 'POST', body: JSON.stringify(body) }),
  patchMatch: (id: string, body: Partial<MatchState>) =>
    request<MatchState>(`/api/matches/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  ball: (id: string, outcome: string) =>
    request<{ match: MatchState; trigger?: string; event?: unknown; runs: number; label: string }>(`/api/matches/${id}/ball`, {
      method: 'POST',
      body: JSON.stringify({ outcome }),
    }),
  assets: () => request<AssetRecord[]>('/api/assets'),
  reconstructionProviders: () =>
    request<{
      available: Array<'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode'>;
      preferred: 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode' | 'none';
      mode: 'ai' | 'local';
      detail: string;
      freeOptions?: Array<{ id: 'ollama' | 'gemini'; label: string; detail: string }>;
    }>('/api/reconstruction/providers'),
  analyzeReference: (body: { reference: ReferenceImageRecord; palette: EntityPalette }) =>
    request<{
      insight: VisionInsight | null;
      provider: 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode' | 'heuristic';
      degraded: boolean;
      warning?: string;
      status: { available: string[]; preferred: string; mode: string; detail: string };
    }>('/api/reconstruction/analyze', { method: 'POST', body: JSON.stringify(body) }),
  reconstructions: () => request<ReconstructionSession[]>('/api/reconstructions'),
  reconstruction: (id: string) => request<ReconstructionSession>(`/api/reconstructions/${id}`),
  createReconstruction: (body: Partial<ReconstructionSession>) =>
    request<ReconstructionSession>('/api/reconstructions', { method: 'POST', body: JSON.stringify(body) }),
  updateReconstruction: (id: string, body: Partial<ReconstructionSession>) =>
    request<ReconstructionSession>(`/api/reconstructions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteReconstruction: (id: string) => request<{ deleted: true }>(`/api/reconstructions/${id}`, { method: 'DELETE' }),
  templates: () => request<UserTemplate[]>('/api/templates'),
  createTemplate: (body: { name: string; category?: string; description?: string; graphic: Graphic; sourceThemeId?: string }) =>
    request<UserTemplate>('/api/templates', { method: 'POST', body: JSON.stringify(body) }),
  updateTemplate: (id: string, body: Partial<{ name: string; category: string; description: string; graphic: Graphic }>) =>
    request<UserTemplate>(`/api/templates/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTemplate: (id: string) => request<{ deleted: true }>(`/api/templates/${id}`, { method: 'DELETE' }),
  createAsset: (body: { name: string; src: string; kind?: string; tags?: string[]; license?: string; size?: string }) =>
    request<AssetRecord>('/api/assets', { method: 'POST', body: JSON.stringify(body) }),
  deleteAsset: (id: string) => request<{ deleted: true }>(`/api/assets/${id}`, { method: 'DELETE' }),
  createExport: (body: { themeId: string; themeName: string; version: string; filename: string; size: string }) =>
    request<StudioDB['exports'][number]>('/api/exports', { method: 'POST', body: JSON.stringify(body) }),
  validate: (body: { theme?: Theme; manifest?: unknown }) =>
    request<import('@/domain/packageSchema').ValidationResult>('/api/packages/validate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  settings: () => request<Record<string, unknown>>('/api/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  stats: () =>
    request<{
      themes: number;
      published: number;
      graphics: number;
      layers: number;
      exports: number;
      listings: number;
      sales: { count: number; gross: number; demo: boolean };
      demoData: boolean;
    }>('/api/stats'),
  reset: () => request<{ reset: true }>('/api/admin/reset', { method: 'POST' }),
};
