import express from 'express';
import http from 'node:http';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Server as SocketServer } from 'socket.io';
import { flush, flushRemote, getDB, initStore, mutate, persist, resetDB, storeInfo } from './store';
import { ping as pingDatabase, pruneEvents, publish, remoteConfigured, storageDriver, storageStatus } from './storage';
import { supabaseEnv } from './supabase';
import { validateManifest, validateTheme } from '../src/domain/packageSchema';
import { createBlankCanvas, createTheme, duplicateTheme } from '../src/domain/themes';
import { applyBall, defaultMatchForTheme, STARTER_MATCHES } from '../src/domain/match';
import { buildGraphic } from '../src/domain/graphics';
import { GRAPHIC_KEYS } from '../src/domain/types';
import { analyzeWithProvider, providerStatus } from './reconstruction';
import { authConfig, authRequired, registerUser, requireUser, requestUser, syncAccount } from './auth';
import {
  accessMap,
  canEdit,
  canManage,
  canView,
  createThemeOwner,
  deleteThemeAccess,
  normalizeEmail,
  profileFor,
  removeInvite,
  removeMember,
  rosterFor,
  shareTheme,
  updateMemberRole,
  visibleThemes,
} from './collab';
import type { Listing, MatchState, Purchase, ReconstructionSession, Review, Theme, ThemeVersion, UserTemplate } from '../src/domain/types';

function loadLocalEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.resolve(process.cwd(), name);
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    source.split(/\r?\n/).forEach((line) => {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (!match) return;
      const key = match[1];
      const value = match[2].replace(/^['"]|['"]$/g, '');
      if (process.env[key] === undefined) process.env[key] = value;
    });
  }
}

loadLocalEnv();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
// Render, Fly and Railway route traffic to the container interface, not loopback.
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.resolve(__dirname, '..');

// Hydrate from Supabase when configured, otherwise seed the local JSON store.
// Top-level await keeps every route below synchronous over the in-memory db.
await initStore();
if (remoteConfigured()) void pruneEvents();

const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 1e7,
});

app.use(express.json({ limit: '60mb' }));
app.use(compression({ threshold: 1024, level: 6 }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

getDB();

const ok = <T>(res: express.Response, data: T) => res.json({ ok: true, data });
const fail = (res: express.Response, status: number, code: string, message: string, extra?: unknown) =>
  res.status(status).json({ ok: false, error: { code, message, ...(extra ? { detail: extra } : {}) } });

/**
 * Built-in components are part of the product contract and cannot be deleted
 * through the studio, so a theme that is missing one is stale data (typically a
 * tab that was open before an upgrade or reset). Repair it on read/write so new
 * components such as Replay appear without wiping the operator's work.
 */
function withBuiltIns(theme: Theme): Theme {
  // Fresh-start themes are intentionally empty. Legacy fresh themes created
  // before the blank-canvas change may contain only auto-added built-ins; clean
  // those back to a single empty canvas.
  if (theme.tags.includes('fresh')) {
    const onlyBuiltIns = theme.graphics.length > 0 && theme.graphics.every((graphic) => (GRAPHIC_KEYS as readonly string[]).includes(graphic.key));
    if (onlyBuiltIns) return { ...theme, graphics: [createBlankCanvas(theme)] };
    return theme;
  }
  const present = new Set(theme.graphics.map((graphic) => graphic.key));
  const missing = GRAPHIC_KEYS.filter((key) => !present.has(key));
  if (missing.length === 0) return theme;
  return {
    ...theme,
    graphics: [...theme.graphics, ...missing.map((key) => buildGraphic(theme, key))],
  };
}

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  const store = storeInfo();
  ok(res, {
    service: 'cricket-motion-studio',
    version: '1.0.0',
    storage: store.driver,
    database: store.target,
    realtime: {
      enabled: store.realtime,
      transport: store.realtime ? 'supabase' : 'socket.io',
      table: store.eventTable,
      channel: store.channel,
    },
    databaseDriver: store.driver,
    sockets: io.engine.clientsCount,
    paymentProvider: process.env.STRIPE_SECRET_KEY ? 'stripe' : 'unconfigured',
  });
});

/**
 * Realtime bootstrap for the browser. Only the anon key is ever returned; it is
 * designed to be public. The service role key never leaves the server.
 */
app.get('/api/realtime/config', (_req, res) => {
  const env = supabaseEnv();
  // Auth and Realtime only need a project URL and a public key. Do not gate
  // this on store hydration: a temporarily unreachable database must not make
  // the sign-in screen think Supabase Auth is missing.
  const enabled = Boolean(env.url && env.anonKey);
  const reason = !env.url
    ? 'SUPABASE_URL is not set'
    : !env.anonKey
      ? 'SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY) is not set'
      : undefined;
  ok(res, {
    enabled,
    url: enabled ? env.url : null,
    anonKey: enabled ? env.anonKey : null,
    table: 'studio_events',
    channel: 'cms-studio',
    fallback: 'socket.io',
    reason,
  });
});

app.get('/api/supabase/status', async (_req, res) => {
  const driver = storageDriver();
  if (driver === 'postgres') {
    const result = await pingDatabase();
    const status = storageStatus();
    return ok(res, {
      configured: true,
      connected: result.ok,
      detail: result.ok ? `${result.detail} · direct PostgreSQL` : result.detail,
      project: status.target,
      storage: storeInfo().driver,
      realtime: false,
      tables: { records: 'studio_records', events: 'studio_events' },
    });
  }
  const env = supabaseEnv();
  if (!env.configured) {
    return ok(res, {
      configured: false,
      detail: 'Set DATABASE_URL (direct PostgreSQL) or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (Supabase) in .env.',
      realtime: false,
    });
  }
  const result = await pingDatabase();
  ok(res, {
    configured: true,
    connected: result.ok,
    detail: result.detail,
    project: env.url,
    storage: storeInfo().driver,
    realtime: env.realtime,
    tables: { records: 'studio_records', events: 'studio_events' },
  });
});

app.get('/api/auth/config', (_req, res) => ok(res, authConfig()));

app.post('/api/auth/register', async (req, res) => {
  const result = await registerUser(req.body?.email, req.body?.password, req.body?.name);
  if (!result.ok) return fail(res, 400, result.code ?? 'REGISTER_FAILED', result.message ?? 'Could not create the account.');
  ok(res, { created: true });
});

/**
 * OBS browser sources have no user session. An output URL is an unlisted link
 * for one theme, so it stays public while studio reads require an account.
 */
app.get('/api/output/bootstrap/:ref?', (req, res) => {
  const db = getDB();
  const ref = (req.params as Record<string, string | undefined>).ref;
  const theme = ref
    ? db.themes.find((entry) => entry.id === ref || entry.slug === ref)
    : db.themes[0];
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'That output theme no longer exists.');
  ok(res, {
    theme: withBuiltIns(theme),
    matches: db.matches,
    settings: db.settings,
  });
});

app.get('/api/output/theme/:id', (req, res) => {
  const theme = getDB().themes.find((entry) => entry.id === req.params.id || entry.slug === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  ok(res, withBuiltIns(theme));
});

// Everything below this line needs an account when Supabase Auth is enabled.
app.use('/api', requireUser);

app.post('/api/auth/sync', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
  const result = syncAccount(user);
  publish('data:invalidate', { collections: ['profiles', 'themeOwners', 'themeMembers', 'themeInvites'] });
  ok(res, result);
});

app.get('/api/auth/me', (req, res) => {
  const user = requestUser(req);
  const profile = user ? profileFor(user) : null;
  if (!profile) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
  ok(res, { profile, access: user ? accessMap(user) : {} });
});

app.get('/api/bootstrap', (req, res) => {
  const db = getDB();
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to open the studio.');
  ok(res, {
    themes: visibleThemes(user).map(withBuiltIns),
    themeAccess: accessMap(user),
    me: profileFor(user),
    listings: db.listings,
    reviews: db.reviews,
    purchases: db.purchases,
    licenses: db.licenses,
    matches: db.matches,
    assets: db.assets,
    exports: db.exports,
    versions: db.versions,
    templates: db.templates,
    settings: db.settings,
  });
});

/* ------------------------------------------------------------------ */
/* Themes                                                              */
/* ------------------------------------------------------------------ */

app.get('/api/themes', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to open the studio.');
  ok(res, visibleThemes(user).map(withBuiltIns));
});

app.get('/api/themes/:id', (req, res) => {
  const user = requestUser(req);
  const theme = getDB().themes.find((t) => t.id === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', `No theme with id ${req.params.id}.`);
  if (!user || !canView(theme.id, user)) return fail(res, 403, 'NO_ACCESS', 'You do not have access to this theme.');
  ok(res, withBuiltIns(theme));
});

app.post('/api/themes', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to create a theme.');
  const body = req.body as Partial<Theme> & { presetArchetype?: Theme['archetype']; fresh?: boolean };
  let theme: Theme;
  if (body.graphics?.length && body.id) {
    theme = body as Theme;
  } else {
    theme = createTheme({
      name: body.name ?? 'Untitled Theme',
      archetype: body.archetype ?? body.presetArchetype ?? 'neon',
      description: body.description,
      author: body.author,
      fresh: body.fresh,
    });
  }
  if (!theme.id) theme.id = `theme-${randomUUID()}`;
  if (theme.graphics?.length) {
    theme = withBuiltIns(theme);
    theme.updatedAt = new Date().toISOString();
    mutate((db) => {
      db.themes = db.themes.filter((entry) => entry.id !== theme.id);
      db.themes.unshift(theme);
    });
    createThemeOwner(theme.id, user.id);
    publish('data:invalidate', { collections: ['themes'] });
  }
  ok(res, theme);
});

app.patch('/api/themes/:id', (req, res) => {
  const user = requestUser(req);
  const existing = getDB().themes.find((t) => t.id === req.params.id);
  if (!existing) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canEdit(existing.id, user)) {
    return fail(res, 403, 'READ_ONLY', 'You have view-only access to this theme.');
  }
  const body = req.body as Partial<Theme> & { patchGraphics?: Theme['graphics']; removeGraphics?: string[] };
  const result = mutate((db) => {
    const idx = db.themes.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return null;
    const stored = db.themes[idx];
    let graphics = stored.graphics;
    const removeKeys = new Set((body.removeGraphics ?? []).filter((key): key is string => typeof key === 'string'));
    if (removeKeys.size) {
      graphics = graphics.filter((graphic) => !removeKeys.has(graphic.key));
    }
    if (body.patchGraphics?.length) {
      // Collaborative saves send only the graphics this editor touched. Merge
      // them by key so two people editing different graphics never overwrite
      // each other's work.
      const patched = new Map(body.patchGraphics.map((graphic) => [graphic.key, graphic]));
      graphics = graphics.map((graphic) => patched.get(graphic.key) ?? graphic);
      body.patchGraphics.forEach((graphic) => {
        if (!graphics.some((item) => item.key === graphic.key)) graphics.push(graphic);
      });
    } else if (body.graphics) {
      graphics = body.graphics;
    }
    const { patchGraphics: _patchGraphics, removeGraphics: _removeGraphics, ...rest } = body;
    const merged: Theme = withBuiltIns({
      ...stored,
      ...rest,
      graphics,
      id: stored.id,
      updatedAt: new Date().toISOString(),
    });
    db.themes[idx] = merged;
    return merged;
  });
  if (!result) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  // Compact socket payload: editors refetch through the authorised API instead
  // of receiving a full theme document over an unauthenticated socket room.
  const compact = {
    id: result.id,
    slug: result.slug,
    updatedAt: result.updatedAt,
    actor: { id: user.id, name: profileFor(user)?.name ?? 'Teammate' },
  };
  io.to(`theme:${result.id}`).emit('theme:update', compact);
  publish('theme:update', compact);
  ok(res, result);
});

app.delete('/api/themes/:id', (req, res) => {
  const user = requestUser(req);
  const theme = getDB().themes.find((t) => t.id === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canManage(theme.id, user)) {
    return fail(res, 403, 'OWNER_ONLY', 'Only the theme owner can delete it.');
  }
  const removed = mutate((db) => {
    const idx = db.themes.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return false;
    db.themes.splice(idx, 1);
    db.listings = db.listings.filter((l) => l.themeId !== req.params.id);
    db.versions = db.versions.filter((v) => v.themeId !== req.params.id);
    return true;
  });
  if (!removed) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  deleteThemeAccess(theme.id);
  publish('data:invalidate', { collections: ['themes', 'listings', 'versions'] });
  ok(res, { deleted: true });
});

app.post('/api/themes/:id/duplicate', (req, res) => {
  const user = requestUser(req);
  const source = getDB().themes.find((t) => t.id === req.params.id);
  if (!source) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canView(source.id, user)) return fail(res, 403, 'NO_ACCESS', 'You do not have access to this theme.');
  const copy = duplicateTheme(source, req.body?.name);
  mutate((db) => {
    db.themes.unshift(copy);
  });
  createThemeOwner(copy.id, user.id);
  publish('data:invalidate', { collections: ['themes'] });
  ok(res, copy);
});

app.get('/api/themes/:id/versions', (req, res) => {
  const user = requestUser(req);
  const theme = getDB().themes.find((t) => t.id === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canView(theme.id, user)) return fail(res, 403, 'NO_ACCESS', 'You do not have access to this theme.');
  ok(res, getDB().versions.filter((v) => v.themeId === req.params.id));
});

app.post('/api/themes/:id/versions', (req, res) => {
  const user = requestUser(req);
  const db = getDB();
  const theme = db.themes.find((t) => t.id === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canEdit(theme.id, user)) return fail(res, 403, 'READ_ONLY', 'View-only access cannot create versions.');
  const version: ThemeVersion = {
    id: randomUUID(),
    themeId: theme.id,
    version: req.body?.version ?? theme.version,
    createdAt: new Date().toISOString(),
    notes: req.body?.notes ?? 'Manual version snapshot',
    snapshot: structuredClone(theme),
  };
  mutate((d) => {
    d.versions.unshift(version);
    const t = d.themes.find((x) => x.id === theme.id);
    if (t && req.body?.version) t.version = req.body.version;
  });
  publish('data:invalidate', { collections: ['versions', 'themes'] });
  ok(res, version);
});

/* ------------------------------------------------------------------ */
/* Sharing                                                             */
/* ------------------------------------------------------------------ */

app.get('/api/themes/:id/members', (req, res) => {
  const user = requestUser(req);
  const theme = getDB().themes.find((t) => t.id === req.params.id);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Theme not found.');
  if (!user || !canManage(theme.id, user)) return fail(res, 403, 'OWNER_ONLY', 'Only the theme owner can manage access.');
  ok(res, rosterFor(theme.id));
});

app.post('/api/themes/:id/share', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to share.');
  const result = shareTheme(req.params.id, user, String(req.body?.email ?? ''), String(req.body?.role ?? ''));
  if (!result.ok) {
    const status = result.code === 'THEME_NOT_FOUND' ? 404 : result.code === 'OWNER_ONLY' ? 403 : 400;
    return fail(res, status, result.code, result.message);
  }
  publish('data:invalidate', { collections: ['themeMembers', 'themeInvites'] });
  ok(res, result);
});

app.patch('/api/themes/:id/members/:userId', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to change access.');
  const result = updateMemberRole(req.params.id, user, req.params.userId, String(req.body?.role ?? ''));
  if (!result.ok) return fail(res, result.code === 'OWNER_ONLY' ? 403 : 400, result.code ?? 'UPDATE_FAILED', result.message ?? 'Could not update access.');
  publish('data:invalidate', { collections: ['themeMembers'] });
  ok(res, { updated: true });
});

app.delete('/api/themes/:id/members/:userId', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to change access.');
  const result = removeMember(req.params.id, user, req.params.userId);
  if (!result.ok) return fail(res, result.code === 'OWNER_ONLY' ? 403 : 400, result.code ?? 'REMOVE_FAILED', result.message ?? 'Could not remove access.');
  publish('data:invalidate', { collections: ['themeMembers'] });
  ok(res, { removed: true });
});

app.delete('/api/themes/:id/invites/:inviteId', (req, res) => {
  const user = requestUser(req);
  if (!user) return fail(res, 401, 'AUTH_REQUIRED', 'Sign in to change access.');
  const result = removeInvite(req.params.id, user, req.params.inviteId);
  if (!result.ok) return fail(res, result.code === 'OWNER_ONLY' ? 403 : 400, result.code ?? 'REMOVE_FAILED', result.message ?? 'Could not cancel the invite.');
  publish('data:invalidate', { collections: ['themeInvites'] });
  ok(res, { removed: true });
});

/* ------------------------------------------------------------------ */
/* Listings / marketplace                                              */
/* ------------------------------------------------------------------ */

app.get('/api/listings', (_req, res) => {
  const db = getDB();
  ok(
    res,
    db.listings.map((l) => ({
      ...l,
      theme: db.themes.find((t) => t.id === l.themeId) ?? null,
      reviews: db.reviews.filter((r) => r.listingId === l.id),
    })),
  );
});

app.post('/api/listings', (req, res) => {
  const db = getDB();
  const user = requestUser(req);
  const theme = db.themes.find((t) => t.id === req.body?.themeId);
  if (!theme) return fail(res, 404, 'THEME_NOT_FOUND', 'Publish a theme that exists in the workspace.');
  if (!user || !canEdit(theme.id, user)) return fail(res, 403, 'READ_ONLY', 'Only editors can publish this theme.');
  const validation = validateTheme(theme);
  if (!validation.ok) {
    return fail(res, 422, 'PACKAGE_INVALID', 'Theme failed validation. Fix errors before publishing.', validation.errors);
  }
  const listing: Listing = {
    id: `listing-${randomUUID()}`,
    themeId: theme.id,
    title: req.body?.title ?? theme.name,
    slug: (req.body?.title ?? theme.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    summary: req.body?.summary ?? theme.tagline,
    description: req.body?.description ?? theme.description,
    category: req.body?.category ?? 'T20',
    price: Number(req.body?.price ?? theme.price ?? 0),
    license: req.body?.license ?? theme.license,
    author: theme.author,
    authorId: 'user-studio',
    rating: 0,
    ratingCount: 0,
    sales: 0,
    featured: false,
    status: 'published',
    version: theme.version,
    previews: req.body?.previews ?? [],
    tags: theme.tags,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  mutate((d) => {
    d.listings.unshift(listing);
    const t = d.themes.find((x) => x.id === theme.id);
    if (t) {
      t.status = 'published';
      t.publishedAt = new Date().toISOString();
      t.price = listing.price;
    }
  });
  publish('data:invalidate', { collections: ['listings', 'themes'] });
  ok(res, listing);
});

app.patch('/api/listings/:id', (req, res) => {
  const user = requestUser(req);
  const target = getDB().listings.find((l) => l.id === req.params.id);
  if (!target) return fail(res, 404, 'LISTING_NOT_FOUND', 'Listing not found.');
  if (!user || !canEdit(target.themeId, user)) return fail(res, 403, 'READ_ONLY', 'Only editors can change this listing.');
  const listing = mutate((db) => {
    const item = db.listings.find((l) => l.id === req.params.id);
    if (!item) return null;
    Object.assign(item, req.body, { id: item.id, updatedAt: new Date().toISOString() });
    return item;
  });
  if (!listing) return fail(res, 404, 'LISTING_NOT_FOUND', 'Listing not found.');
  publish('data:invalidate', { collections: ['listings'] });
  ok(res, listing);
});

app.get('/api/listings/:id/reviews', (req, res) => {
  ok(res, getDB().reviews.filter((r) => r.listingId === req.params.id));
});

app.post('/api/listings/:id/reviews', (req, res) => {
  const body = req.body ?? {};
  if (!body.rating || body.rating < 1 || body.rating > 5 || !String(body.body ?? '').trim()) {
    return fail(res, 400, 'REVIEW_INVALID', 'A rating from 1–5 and a review body are required.');
  }
  const listing = getDB().listings.find((l) => l.id === req.params.id);
  if (!listing) return fail(res, 404, 'LISTING_NOT_FOUND', 'Listing not found.');
  const review: Review = {
    id: randomUUID(),
    listingId: listing.id,
    author: String(body.author ?? 'Verified buyer').slice(0, 60),
    rating: Number(body.rating),
    body: String(body.body).slice(0, 1200),
    createdAt: new Date().toISOString(),
  };
  mutate((db) => {
    db.reviews.unshift(review);
    const all = db.reviews.filter((r) => r.listingId === listing.id);
    const avg = all.reduce((n, r) => n + r.rating, 0) / all.length;
    const item = db.listings.find((l) => l.id === listing.id);
    if (item) {
      item.rating = Math.round(avg * 10) / 10;
      item.ratingCount = all.length;
    }
  });
  publish('data:invalidate', { collections: ['reviews', 'listings'] });
  ok(res, review);
});

app.post('/api/purchases', (req, res) => {
  const db = getDB();
  const listing = db.listings.find((l) => l.id === req.body?.listingId);
  if (!listing) return fail(res, 404, 'LISTING_NOT_FOUND', 'Listing not found.');
  const demo = listing.price > 0 && req.body?.mode === 'demo';
  if (listing.price > 0 && !demo) {
    if (!process.env.STRIPE_SECRET_KEY) {
      return fail(
        res,
        501,
        'PAYMENT_PROVIDER_REQUIRED',
        'Paid checkout needs a payment provider. Set STRIPE_SECRET_KEY and implement the checkout route, or acquire an evaluation license.',
        {
          boundary: {
            env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
            route: 'POST /api/checkout',
            docs: 'README.md#payments',
          },
        },
      );
    }
    return fail(res, 501, 'CHECKOUT_NOT_IMPLEMENTED', 'A Stripe key is present but the checkout session route is not implemented in this build. See README.md#payments.');
  }
  const purchase: Purchase = {
    id: randomUUID(),
    listingId: listing.id,
    themeId: listing.themeId,
    buyerId: 'user-demo',
    buyerName: String(req.body?.buyerName ?? 'Demo buyer'),
    price: demo ? 0 : listing.price,
    license: demo ? 'Evaluation' : listing.license,
    status: 'demo',
    createdAt: new Date().toISOString(),
  };
  mutate((d) => {
    d.purchases.unshift(purchase);
    d.licenses.unshift({
      id: randomUUID(),
      purchaseId: purchase.id,
      listingId: listing.id,
      key: `CMS-${randomUUID().slice(0, 4).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`,
      licensee: purchase.buyerName,
      scope: demo ? 'Evaluation only — not cleared for broadcast' : `${listing.license} — single production`,
      issuedAt: purchase.createdAt,
    });
    const item = d.listings.find((l) => l.id === listing.id);
    if (item && !demo) item.sales += 1;
  });
  publish('data:invalidate', { collections: ['purchases', 'licenses', 'listings'] });
  ok(res, purchase);
});

app.post('/api/checkout', (_req, res) => {
  if (!process.env.STRIPE_SECRET_KEY) {
    return fail(res, 501, 'PAYMENT_PROVIDER_REQUIRED', 'No payment provider is configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to enable checkout.');
  }
  fail(res, 501, 'CHECKOUT_NOT_IMPLEMENTED', 'Checkout integration boundary is documented but not enabled in this build.');
});

/* ------------------------------------------------------------------ */
/* Matches                                                             */
/* ------------------------------------------------------------------ */

app.get('/api/matches', (_req, res) => ok(res, getDB().matches));

app.get('/api/matches/:id', (req, res) => {
  const match = getDB().matches.find((m) => m.id === req.params.id);
  if (!match) return fail(res, 404, 'MATCH_NOT_FOUND', 'Match not found.');
  ok(res, match);
});

app.post('/api/matches', (req, res) => {
  const themeId = req.body?.themeId as string | undefined;
  const base = themeId
    ? STARTER_MATCHES.find((m) => m.themeId === themeId) ?? defaultMatchForTheme(themeId, STARTER_MATCHES)
    : STARTER_MATCHES[0];
  const match: MatchState = {
    ...structuredClone(base),
    id: `match-${randomUUID()}`,
    themeId: themeId ?? base.themeId,
    updatedAt: new Date().toISOString(),
  };
  mutate((db) => {
    db.matches.unshift(match);
  });
  ok(res, match);
});

app.patch('/api/matches/:id', (req, res) => {
  const match = mutate((db) => {
    const item = db.matches.find((m) => m.id === req.params.id);
    if (!item) return null;
    Object.assign(item, req.body, { id: item.id, updatedAt: new Date().toISOString() });
    return item;
  });
  if (!match) return fail(res, 404, 'MATCH_NOT_FOUND', 'Match not found.');
  broadcastMatch(match);
  ok(res, match);
});

app.post('/api/matches/:id/state', (req, res) => {
  const match = req.body?.match as MatchState | undefined;
  if (!match) return fail(res, 400, 'STATE_REQUIRED', 'Body must include a match state.');
  const saved = mutate((db) => {
    const idx = db.matches.findIndex((m) => m.id === req.params.id);
    if (idx < 0) return null;
    match.id = req.params.id;
    match.updatedAt = new Date().toISOString();
    db.matches[idx] = match;
    return match;
  });
  if (!saved) return fail(res, 404, 'MATCH_NOT_FOUND', 'Match not found.');
  broadcastMatch(saved);
  if (req.body?.graphic) {
    emitCommand(saved.themeId, saved.id, {
      graphic: req.body.graphic,
      event: req.body.event,
      nonce: Date.now(),
      source: 'api',
    });
  }
  ok(res, saved);
});

app.post('/api/matches/:id/ball', (req, res) => {
  const outcome = String(req.body?.outcome ?? '0');
  const result = mutate((db) => {
    const idx = db.matches.findIndex((m) => m.id === req.params.id);
    if (idx < 0) return null;
    const ball = applyBall(db.matches[idx], outcome);
    db.matches[idx] = ball.match;
    return ball;
  });
  if (!result) return fail(res, 404, 'MATCH_NOT_FOUND', 'Match not found.');
  const saved = result.match;
  broadcastMatch(saved);
  if (result.trigger) {
    emitCommand(saved.themeId, saved.id, {
      graphic: result.trigger,
      event: result.event,
      nonce: Date.now(),
      source: 'ball',
    });
  }
  ok(res, result);
});

app.post('/api/live/:matchId', (req, res) => {
  const body = req.body ?? {};
  const saved = mutate((db) => {
    const idx = db.matches.findIndex((m) => m.id === req.params.matchId);
    if (idx < 0) return null;
    if (body.match) {
      body.match.id = req.params.matchId;
      body.match.updatedAt = new Date().toISOString();
      db.matches[idx] = body.match;
    }
    return db.matches[idx];
  });
  if (!saved) return fail(res, 404, 'MATCH_NOT_FOUND', 'Match not found.');
  broadcastMatch(saved);
  if (body.graphic) {
    emitCommand(saved.themeId, saved.id, {
      graphic: body.graphic,
      event: body.event,
      nonce: Date.now(),
      source: 'external',
    });
  }
  ok(res, { match: saved, broadcast: true });
});

/**
 * Transport-neutral cue endpoint. Used by the browser when the Socket.IO
 * connection is unavailable and by external automation that prefers REST.
 * Persisted to Supabase studio_events, then fanned out to every subscriber.
 */
app.post('/api/graphics/command', (req, res) => {
  const body = req.body ?? {};
  const themeId = String(body.themeId ?? '');
  const graphic = String(body.graphic ?? '');
  if (!themeId || !graphic) return fail(res, 400, 'COMMAND_INVALID', 'themeId and graphic are required.');
  emitCommand(themeId, String(body.matchId ?? ''), {
    graphic,
    event: body.event,
    scene: body.scene,
    nonce: body.nonce ?? Date.now(),
    source: body.source ?? 'api',
  });
  ok(res, { sent: true });
});

/* ------------------------------------------------------------------ */
/* Assets / exports / settings / validation                            */
/* ------------------------------------------------------------------ */

app.get('/api/assets', (_req, res) => ok(res, getDB().assets));

app.post('/api/assets', (req, res) => {
  const body = req.body ?? {};
  if (!body.src || !body.name) return fail(res, 400, 'ASSET_INVALID', 'Asset name and src are required.');
  if (!String(body.src).startsWith('data:') && !String(body.src).startsWith('http')) {
    return fail(res, 400, 'ASSET_SRC', 'Asset src must be a data URL or an https URL.');
  }
  const asset = {
    id: `asset-${randomUUID()}`,
    name: String(body.name),
    kind: body.kind ?? 'upload',
    src: String(body.src),
    tags: Array.isArray(body.tags) ? body.tags : ['upload'],
    createdAt: new Date().toISOString(),
    size: body.size,
    license: body.license ?? 'User supplied — verify rights before broadcast',
  };
  mutate((db) => {
    db.assets.unshift(asset);
  });
  publish('data:invalidate', { collections: ['assets'] });
  ok(res, asset);
});

app.delete('/api/assets/:id', (req, res) => {
  const removed = mutate((db) => {
    const idx = db.assets.findIndex((a) => a.id === req.params.id);
    if (idx < 0) return false;
    db.assets.splice(idx, 1);
    return true;
  });
  if (!removed) return fail(res, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
  publish('data:invalidate', { collections: ['assets'] });
  ok(res, { deleted: true });
});

/* ------------------------------------------------------------------ */
/* My templates                                                        */
/* ------------------------------------------------------------------ */

app.get('/api/templates', (_req, res) => ok(res, getDB().templates));

app.post('/api/templates', (req, res) => {
  const body = req.body ?? {};
  if (!String(body.name ?? '').trim()) return fail(res, 400, 'TEMPLATE_NAME', 'A template name is required.');
  if (!body.graphic?.elements?.length) return fail(res, 400, 'TEMPLATE_GRAPHIC', 'A graphic document is required.');
  const now = new Date().toISOString();
  const template: UserTemplate = {
    id: `template-${randomUUID()}`,
    name: String(body.name).slice(0, 80),
    category: String(body.category ?? 'Custom').slice(0, 40),
    description: body.description ? String(body.description).slice(0, 400) : undefined,
    graphic: body.graphic,
    sourceThemeId: body.sourceThemeId,
    createdAt: now,
    updatedAt: now,
  };
  mutate((db) => {
    db.templates.unshift(template);
  });
  publish('data:invalidate', { collections: ['templates'] });
  ok(res, template);
});

app.patch('/api/templates/:id', (req, res) => {
  const updated = mutate((db) => {
    const item = db.templates.find((t) => t.id === req.params.id);
    if (!item) return null;
    if (req.body?.name) item.name = String(req.body.name).slice(0, 80);
    if (req.body?.category) item.category = String(req.body.category).slice(0, 40);
    if (req.body?.description != null) item.description = String(req.body.description).slice(0, 400);
    if (req.body?.graphic?.elements?.length) item.graphic = req.body.graphic;
    item.updatedAt = new Date().toISOString();
    return item;
  });
  if (!updated) return fail(res, 404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
  publish('data:invalidate', { collections: ['templates'] });
  ok(res, updated);
});

app.delete('/api/templates/:id', (req, res) => {
  const removed = mutate((db) => {
    const idx = db.templates.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return false;
    db.templates.splice(idx, 1);
    return true;
  });
  if (!removed) return fail(res, 404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
  publish('data:invalidate', { collections: ['templates'] });
  ok(res, { deleted: true });
});

app.post('/api/exports', (req, res) => {
  const record = {
    id: randomUUID(),
    themeId: String(req.body?.themeId ?? ''),
    themeName: String(req.body?.themeName ?? ''),
    version: String(req.body?.version ?? ''),
    filename: String(req.body?.filename ?? ''),
    createdAt: new Date().toISOString(),
    size: String(req.body?.size ?? ''),
  };
  mutate((db) => {
    db.exports.unshift(record);
  });
  publish('data:invalidate', { collections: ['exports'] });
  ok(res, record);
});

app.post('/api/packages/validate', (req, res) => {
  if (req.body?.theme) {
    const result = validateTheme(req.body.theme);
    if (req.body?.manifest) {
      const m = validateManifest(req.body.manifest);
      result.errors.push(...m.errors);
      result.warnings.push(...m.warnings);
      result.info.push(...m.info);
      result.ok = result.errors.length === 0;
    }
    return ok(res, result);
  }
  if (req.body?.manifest) return ok(res, validateManifest(req.body.manifest));
  fail(res, 400, 'VALIDATION_INPUT', 'Provide a theme or manifest to validate.');
});

app.get('/api/settings', (_req, res) => ok(res, getDB().settings));

app.patch('/api/settings', (req, res) => {
  const settings = mutate((db) => {
    db.settings = { ...db.settings, ...(req.body ?? {}) };
    return db.settings;
  });
  publish('data:invalidate', { collections: ['settings'] });
  ok(res, settings);
});

app.get('/api/stats', (_req, res) => {
  const db = getDB();
  const sales = db.purchases.filter((p) => p.status === 'paid' || p.status === 'demo');
  ok(res, {
    themes: db.themes.length,
    published: db.themes.filter((t) => t.status === 'published').length,
    graphics: db.themes.reduce((n, t) => n + t.graphics.length, 0),
    layers: db.themes.reduce((n, t) => n + t.graphics.reduce((m, g) => m + g.elements.length, 0), 0),
    exports: db.exports.length,
    listings: db.listings.filter((l) => l.status === 'published').length,
    sales: { count: sales.length, gross: sales.reduce((n, p) => n + p.price, 0), demo: true },
    demoData: true,
  });
});

app.post('/api/admin/reset', async (req, res) => {
  const user = requestUser(req);
  const ownerEmail = normalizeEmail(process.env.STUDIO_OWNER_EMAIL);
  if (authRequired() && (!ownerEmail || normalizeEmail(user?.email) !== ownerEmail)) {
    return fail(res, 403, 'OWNER_ONLY', 'Set STUDIO_OWNER_EMAIL and sign in as that account to reset the workspace.');
  }
  await resetDB();
  publish('data:invalidate', { collections: ['all'] });
  ok(res, { reset: true });
});

/* ------------------------------------------------------------------ */
/* Image-to-theme reconstruction                                      */
/* ------------------------------------------------------------------ */

function validImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/(png|jpe?g|webp);base64,/i.test(value) && value.length < 32_000_000;
}

app.get('/api/reconstruction/providers', (_req, res) => {
  ok(res, providerStatus());
});

app.post('/api/reconstruction/analyze', async (req, res, next) => {
  try {
    const reference = req.body?.reference;
    if (!reference || typeof reference !== 'object') return fail(res, 400, 'REFERENCE_REQUIRED', 'A reference image is required.');
    if (!validImageDataUrl(reference.dataUrl)) return fail(res, 400, 'REFERENCE_IMAGE', 'Reference must be a PNG, JPG, JPEG or WEBP data URL.');
    const status = providerStatus();
    const result = await analyzeWithProvider(reference, req.body?.palette ?? {});
    ok(res, { ...result, status });
  } catch (err) {
    next(err);
  }
});

app.get('/api/reconstructions', (_req, res) => {
  const db = getDB();
  ok(res, [...db.reconstructions].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)));
});

app.get('/api/reconstructions/:id', (req, res) => {
  const session = getDB().reconstructions.find((entry) => entry.id === req.params.id);
  if (!session) return fail(res, 404, 'RECONSTRUCTION_NOT_FOUND', 'Reconstruction session not found.');
  ok(res, session);
});

app.post('/api/reconstructions', (req, res) => {
  const body = req.body ?? {};
  const references = Array.isArray(body.references) ? body.references : [];
  if (references.length > 8) return fail(res, 400, 'TOO_MANY_REFERENCES', 'A session supports up to 8 reference images.');
  if (references.some((reference: { dataUrl?: unknown }) => !validImageDataUrl(reference?.dataUrl))) {
    return fail(res, 400, 'REFERENCE_IMAGE', 'Every reference must be a PNG, JPG, JPEG or WEBP data URL.');
  }
  const now = new Date().toISOString();
  const session: ReconstructionSession = {
    id: `reconstruction-${randomUUID()}`,
    name: String(body.name ?? `Image study · ${new Date().toLocaleDateString()}`).slice(0, 100),
    status: body.status ?? 'draft',
    step: Number(body.step ?? 1),
    references,
    analyses: Array.isArray(body.analyses) ? body.analyses : [],
    options: body.options,
    themeId: body.themeId,
    theme: body.theme,
    packageSummary: body.packageSummary,
    error: body.error,
    createdAt: now,
    updatedAt: now,
  };
  mutate((db) => {
    db.reconstructions.unshift(session);
    if (db.reconstructions.length > 24) db.reconstructions.length = 24;
  });
  publish('data:invalidate', { collections: ['reconstructions'] });
  ok(res, session);
});

app.patch('/api/reconstructions/:id', (req, res) => {
  const updated = mutate((db) => {
    const session = db.reconstructions.find((entry) => entry.id === req.params.id);
    if (!session) return null;
    const body = req.body ?? {};
    const allowed = ['name', 'status', 'step', 'references', 'analyses', 'options', 'themeId', 'theme', 'packageSummary', 'error'] as const;
    allowed.forEach((key) => {
      if (body[key] !== undefined) (session as unknown as Record<string, unknown>)[key] = body[key];
    });
    if (Array.isArray(session.references) && session.references.length > 8) session.references = session.references.slice(0, 8);
    session.updatedAt = new Date().toISOString();
    return session;
  });
  if (!updated) return fail(res, 404, 'RECONSTRUCTION_NOT_FOUND', 'Reconstruction session not found.');
  publish('data:invalidate', { collections: ['reconstructions'] });
  ok(res, updated);
});

app.delete('/api/reconstructions/:id', (req, res) => {
  const removed = mutate((db) => {
    const index = db.reconstructions.findIndex((entry) => entry.id === req.params.id);
    if (index < 0) return false;
    db.reconstructions.splice(index, 1);
    return true;
  });
  if (!removed) return fail(res, 404, 'RECONSTRUCTION_NOT_FOUND', 'Reconstruction session not found.');
  publish('data:invalidate', { collections: ['reconstructions'] });
  ok(res, { deleted: true });
});

/* ------------------------------------------------------------------ */
/* Sockets                                                             */
/* ------------------------------------------------------------------ */

function emitCommand(themeId: string, matchId: string, payload: Record<string, unknown>) {
  const scene = typeof payload.scene === 'string' ? payload.scene : undefined;
  const envelope = { themeId, matchId, ...payload };
  publish('graphics:command', envelope);
  if (scene) {
    io.to(`scene:${scene}`).emit('graphics:command', envelope);
    return;
  }
  io.to(`theme:${themeId}`).to(`match:${matchId}`).emit('graphics:command', envelope);
}

function broadcastMatch(match: MatchState) {
  io.to(`match:${match.id}`).to(`theme:${match.themeId}`).emit('match:update', match);
  publish('match:update', match);
  persist();
}

io.on('connection', (socket) => {
  const rooms = new Set<string>();
  const join = (room: string) => {
    if (!room || rooms.has(room)) return;
    rooms.add(room);
    socket.join(room);
  };

  socket.emit('connected', { id: socket.id, time: Date.now() });

  socket.on('output:join', (payload: { themeId?: string; matchId?: string; scene?: string }) => {
    if (payload.themeId) join(`theme:${payload.themeId}`);
    if (payload.matchId) join(`match:${payload.matchId}`);
    if (payload.scene) join(`scene:${payload.scene}`);
    socket.emit('output:ready', {
      themeId: payload.themeId,
      matchId: payload.matchId,
      scene: payload.scene,
      clients: io.engine.clientsCount,
    });
  });

  socket.on('studio:join', (payload: { themeId?: string }) => {
    if (payload.themeId) join(`theme:${payload.themeId}`);
  });

  socket.on('graphics:command', (payload: { themeId: string; matchId?: string; graphic: string; event?: unknown; nonce?: number; scene?: string }) => {
    if (!payload?.themeId) return;
    emitCommand(payload.themeId, payload.matchId ?? '', {
      graphic: payload.graphic,
      event: payload.event,
      nonce: payload.nonce ?? Date.now(),
      scene: payload.scene,
      source: 'control',
    });
  });

  socket.on('match:push', (payload: { match: MatchState }) => {
    if (!payload?.match?.id) return;
    try {
      const saved = mutate((db) => {
        const idx = db.matches.findIndex((m) => m.id === payload.match.id);
        if (idx >= 0) db.matches[idx] = { ...payload.match, updatedAt: new Date().toISOString() };
        return idx >= 0 ? db.matches[idx] : payload.match;
      });
      broadcastMatch(saved);
      socket.emit('match:ack', { id: saved.id, updatedAt: saved.updatedAt });
    } catch (err) {
      socket.emit('match:error', { message: 'Could not persist match state.' });
      console.error(err);
    }
  });

  socket.on('score:ball', (payload: { matchId: string; outcome: string }) => {
    const saved = mutate((db) => {
      const idx = db.matches.findIndex((m) => m.id === payload.matchId);
      if (idx < 0) return null;
      const result = applyBall(db.matches[idx], payload.outcome);
      db.matches[idx] = result.match;
      if (result.trigger) {
        setTimeout(() => {
          emitCommand(result.match.themeId, result.match.id, {
            graphic: result.trigger,
            event: result.event,
            nonce: Date.now(),
            source: 'score',
          });
        }, 60);
      }
      return result.match;
    });
    if (saved) broadcastMatch(saved);
  });

  socket.on('presence:ping', () => {
    socket.emit('presence:pong', { time: Date.now(), clients: io.engine.clientsCount });
  });

  socket.on('disconnect', () => {
    rooms.clear();
  });
});

/* ------------------------------------------------------------------ */
/* Static client                                                       */
/* ------------------------------------------------------------------ */

const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  // Vite output is content-hashed: cache it hard, but never cache index.html,
  // so a deploy on Render cannot serve an old document that points at deleted
  // asset files.
  app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true, index: false }));
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[api]', err);
  fail(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
});

server.listen(PORT, HOST, () => {
  const store = storeInfo();
  const label = store.driver === 'supabase' ? 'Supabase' : store.driver === 'postgres' ? 'PostgreSQL' : 'local JSON';
  console.log(`\n  Cricket Motion Studio API  →  http://${HOST}:${PORT}`);
  console.log(`  Storage                    →  ${label} · ${store.target}`);
  console.log(`  Realtime                   →  ${store.realtime ? `Supabase (${store.eventTable})` : 'Socket.IO'}\n`);
});

if (remoteConfigured()) {
  setInterval(() => {
    void pruneEvents();
  }, 60 * 60 * 1000).unref();
}

/**
 * Hosting platforms send SIGTERM when a deploy replaces the instance. Flush the
 * JSON store and drop sockets before the process exits so no write is lost.
 */
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, flushing storage`);
  flush();
  try {
    await flushRemote();
  } catch (err) {
    console.error('[server] remote flush failed', err);
  }
  io.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 4000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
