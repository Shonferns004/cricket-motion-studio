import { randomUUID } from 'node:crypto';
import { getDB, mutate } from './store';
import type { AuthUser } from './auth';
import type {
  StudioProfile,
  Theme,
  ThemeAccess,
  ThemeInvite,
  ThemeMember,
  ThemeMemberRole,
  ThemeOwner,
} from '../src/domain/types';

/**
 * Team access metadata lives in the same Supabase document store as themes, so
 * no extra tables or migrations are required. The server is the only writer.
 */

export const LOCAL_USER: AuthUser = {
  id: 'local-operator',
  email: 'local@studio',
  name: 'Local operator',
};

/** Starter themes stay readable by every signed-in account as a template shelf. */
const LIBRARY_THEME_IDS = new Set([
  'theme-neon-strike',
  'theme-royal-premier',
  'theme-stadium-edge',
  'theme-t20-arena',
]);

const PROFILE_COLORS = ['#cf4324', '#086f8b', '#0f7a52', '#8a5a00', '#7c3aed', '#c81d33', '#2563eb'];

function profileColor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PROFILE_COLORS[hash % PROFILE_COLORS.length];
}

export function isLibraryTheme(themeId: string): boolean {
  return LIBRARY_THEME_IDS.has(themeId);
}

export function normalizeEmail(email: string | undefined | null): string {
  return String(email ?? '').trim().toLowerCase();
}

export function profileByEmail(email: string): StudioProfile | undefined {
  const target = normalizeEmail(email);
  if (!target) return undefined;
  return getDB().profiles.find((profile) => profile.email.toLowerCase() === target);
}

export function profileById(userId: string): StudioProfile | undefined {
  return getDB().profiles.find((profile) => profile.id === userId);
}

/** Create or refresh the profile row for a signed-in user. */
export function ensureProfile(user: AuthUser): StudioProfile {
  return mutate((db) => {
    const now = new Date().toISOString();
    const email = normalizeEmail(user.email);
    let profile = db.profiles.find((entry) => entry.id === user.id);
    if (!profile) {
      const taken = db.profiles.find((entry) => entry.email.toLowerCase() === email);
      if (taken) {
        profile = taken;
        profile.id = user.id;
      } else {
        profile = {
          id: user.id,
          email,
          name: user.name?.trim() || email.split('@')[0] || 'Studio user',
          color: profileColor(user.id),
          createdAt: now,
          lastSeenAt: now,
        };
        db.profiles.push(profile);
      }
    }
    profile.email = email || profile.email;
    if (user.name?.trim()) profile.name = user.name.trim();
    profile.lastSeenAt = now;
    return profile;
  });
}

export function profileFor(user: AuthUser | undefined): StudioProfile | null {
  if (!user) return null;
  const existing = profileById(user.id);
  if (existing) return existing;
  return {
    id: user.id,
    email: normalizeEmail(user.email),
    name: user.name?.trim() || normalizeEmail(user.email).split('@')[0] || 'Studio user',
    color: profileColor(user.id),
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  };
}

function ownerRecord(themeId: string): ThemeOwner | undefined {
  return getDB().themeOwners.find((owner) => owner.themeId === themeId);
}

function memberRecord(themeId: string, userId: string): ThemeMember | undefined {
  return getDB().themeMembers.find((member) => member.themeId === themeId && member.userId === userId);
}

export function themeRole(themeId: string, user: AuthUser): ThemeAccess['role'] | null {
  if (user.id === LOCAL_USER.id) return 'owner';
  const owner = ownerRecord(themeId);
  if (owner) {
    if (owner.ownerId === user.id) return 'owner';
    const member = memberRecord(themeId, user.id);
    return member?.role ?? null;
  }
  // Unowned starter themes are a shared template shelf, read-only until duplicated.
  if (LIBRARY_THEME_IDS.has(themeId)) return 'viewer';
  return null;
}

export function accessFor(theme: Theme, user: AuthUser): ThemeAccess | null {
  const role = themeRole(theme.id, user);
  if (!role) return null;
  const owner = ownerRecord(theme.id);
  const ownerProfile = owner ? profileById(owner.ownerId) : undefined;
  const memberCount = getDB().themeMembers.filter((entry) => entry.themeId === theme.id).length;
  return {
    role,
    source: role === 'owner' ? 'owned' : owner ? 'shared' : 'library',
    ownerName: ownerProfile?.name,
    memberCount,
  };
}

export function canView(themeId: string, user: AuthUser): boolean {
  return Boolean(themeRole(themeId, user));
}

export function canEdit(themeId: string, user: AuthUser): boolean {
  const role = themeRole(themeId, user);
  return role === 'owner' || role === 'editor';
}

export function canManage(themeId: string, user: AuthUser): boolean {
  return themeRole(themeId, user) === 'owner';
}

export function visibleThemes(user: AuthUser): Theme[] {
  return getDB().themes.filter((theme) => canView(theme.id, user));
}

export function accessMap(user: AuthUser): Record<string, ThemeAccess> {
  const map: Record<string, ThemeAccess> = {};
  for (const theme of getDB().themes) {
    const access = accessFor(theme, user);
    if (access) map[theme.id] = access;
  }
  return map;
}

/**
 * Themes created before accounts existed have no owner. The first owner to sign
 * in adopts them, except the four starter themes which stay a shared library.
 * Set STUDIO_OWNER_EMAIL to restrict adoption to one account.
 */
export function claimLegacyThemes(user: AuthUser): number {
  const restricted = normalizeEmail(process.env.STUDIO_OWNER_EMAIL);
  if (restricted && restricted !== normalizeEmail(user.email)) return 0;
  return mutate((db) => {
    const now = new Date().toISOString();
    let claimed = 0;
    for (const theme of db.themes) {
      if (db.themeOwners.some((owner) => owner.themeId === theme.id)) continue;
      db.themeOwners.push({ id: theme.id, themeId: theme.id, ownerId: user.id, createdAt: now });
      claimed += 1;
    }
    return claimed;
  });
}

/** Convert pending email invitations into memberships after sign-in/sign-up. */
export function applyInvites(user: AuthUser): number {
  const email = normalizeEmail(user.email);
  if (!email) return 0;
  return mutate((db) => {
    const matched = db.themeInvites.filter((invite) => invite.email.toLowerCase() === email);
    if (!matched.length) return 0;
    const now = new Date().toISOString();
    for (const invite of matched) {
      const owner = db.themeOwners.find((entry) => entry.themeId === invite.themeId);
      if (owner?.ownerId === user.id) continue;
      const id = `${invite.themeId}:${user.id}`;
      const existing = db.themeMembers.find((member) => member.id === id);
      if (existing) {
        existing.role = invite.role;
        existing.email = email;
        existing.name = user.name?.trim() || existing.name;
      } else {
        db.themeMembers.push({
          id,
          themeId: invite.themeId,
          userId: user.id,
          role: invite.role,
          email,
          name: user.name?.trim() || email.split('@')[0],
          addedBy: invite.invitedBy,
          createdAt: now,
        });
      }
    }
    const removed = new Set(matched.map((invite) => invite.id));
    db.themeInvites = db.themeInvites.filter((invite) => !removed.has(invite.id));
    return matched.length;
  });
}

export function hasInvite(email: string): boolean {
  const target = normalizeEmail(email);
  return getDB().themeInvites.some((invite) => invite.email.toLowerCase() === target);
}

export function createThemeOwner(themeId: string, userId: string): void {
  mutate((db) => {
    if (db.themeOwners.some((owner) => owner.themeId === themeId)) return;
    db.themeOwners.push({ id: themeId, themeId, ownerId: userId, createdAt: new Date().toISOString() });
  });
}

export function deleteThemeAccess(themeId: string): void {
  mutate((db) => {
    db.themeOwners = db.themeOwners.filter((owner) => owner.themeId !== themeId);
    db.themeMembers = db.themeMembers.filter((member) => member.themeId !== themeId);
    db.themeInvites = db.themeInvites.filter((invite) => invite.themeId !== themeId);
  });
}

export interface ThemeRoster {
  owner: { id: string; name: string; email: string; color: string } | null;
  members: Array<{ id: string; userId: string; name: string; email: string; role: ThemeMemberRole; color: string }>;
  invites: Array<{ id: string; email: string; role: ThemeMemberRole; createdAt: string }>;
}

export function rosterFor(themeId: string): ThemeRoster {
  const db = getDB();
  const owner = db.themeOwners.find((entry) => entry.themeId === themeId);
  const ownerProfile = owner ? db.profiles.find((profile) => profile.id === owner.ownerId) : undefined;
  const members = db.themeMembers
    .filter((member) => member.themeId === themeId)
    .map((member) => {
      const profile = db.profiles.find((entry) => entry.id === member.userId);
      return {
        id: member.id,
        userId: member.userId,
        name: profile?.name ?? member.name,
        email: profile?.email ?? member.email,
        role: member.role,
        color: profile?.color ?? profileColor(member.userId),
      };
    });
  const invites = db.themeInvites
    .filter((invite) => invite.themeId === themeId)
    .map((invite) => ({ id: invite.id, email: invite.email, role: invite.role, createdAt: invite.createdAt }));
  return {
    owner: owner
      ? {
          id: owner.ownerId,
          name: ownerProfile?.name ?? 'Owner',
          email: ownerProfile?.email ?? '',
          color: ownerProfile?.color ?? profileColor(owner.ownerId),
        }
      : null,
    members,
    invites,
  };
}

export type ShareOutcome =
  | { ok: true; invited: boolean; email: string; role: ThemeMemberRole }
  | { ok: false; code: string; message: string };

export function shareTheme(
  themeId: string,
  actor: AuthUser,
  emailRaw: string,
  role: string,
): ShareOutcome {
  const email = normalizeEmail(emailRaw);
  const db = getDB();
  const theme = db.themes.find((entry) => entry.id === themeId);
  if (!theme) return { ok: false, code: 'THEME_NOT_FOUND', message: 'Theme not found.' };
  if (!canManage(themeId, actor)) {
    return { ok: false, code: 'OWNER_ONLY', message: 'Only the theme owner can manage access.' };
  }
  if (!email || !email.includes('@')) {
    return { ok: false, code: 'EMAIL_INVALID', message: 'Enter a valid email address.' };
  }
  if (role !== 'editor' && role !== 'viewer') {
    return { ok: false, code: 'ROLE_INVALID', message: 'Choose editor or viewer access.' };
  }
  const owner = ownerRecord(themeId);
  if (owner && normalizeEmail(db.profiles.find((p) => p.id === owner.ownerId)?.email) === email) {
    return { ok: false, code: 'OWNER_ALREADY', message: 'The owner already has full access.' };
  }
  const profile = db.profiles.find((entry) => entry.email.toLowerCase() === email);

  mutate((d) => {
    d.themeInvites = d.themeInvites.filter(
      (invite) => !(invite.themeId === themeId && invite.email.toLowerCase() === email),
    );
    if (profile) {
      const id = `${themeId}:${profile.id}`;
      const existing = d.themeMembers.find((member) => member.id === id);
      if (existing) {
        existing.role = role;
        existing.email = profile.email;
        existing.name = profile.name;
      } else {
        d.themeMembers.push({
          id,
          themeId,
          userId: profile.id,
          role,
          email: profile.email,
          name: profile.name,
          addedBy: actor.id,
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      d.themeInvites.push({
        id: `invite-${randomUUID()}`,
        themeId,
        email,
        role,
        invitedBy: actor.id,
        createdAt: new Date().toISOString(),
      });
    }
  });

  return { ok: true, invited: !profile, email, role };
}

export function updateMemberRole(
  themeId: string,
  actor: AuthUser,
  userId: string,
  role: string,
): { ok: boolean; code?: string; message?: string } {
  if (!canManage(themeId, actor)) {
    return { ok: false, code: 'OWNER_ONLY', message: 'Only the theme owner can change access.' };
  }
  if (role !== 'editor' && role !== 'viewer') {
    return { ok: false, code: 'ROLE_INVALID', message: 'Choose editor or viewer access.' };
  }
  const changed = mutate((db) => {
    const member = db.themeMembers.find((entry) => entry.themeId === themeId && entry.userId === userId);
    if (!member) return false;
    member.role = role;
    return true;
  });
  return changed
    ? { ok: true }
    : { ok: false, code: 'MEMBER_NOT_FOUND', message: 'That person no longer has access.' };
}

export function removeMember(
  themeId: string,
  actor: AuthUser,
  userId: string,
): { ok: boolean; code?: string; message?: string } {
  if (!canManage(themeId, actor)) {
    return { ok: false, code: 'OWNER_ONLY', message: 'Only the theme owner can change access.' };
  }
  const removed = mutate((db) => {
    const before = db.themeMembers.length;
    db.themeMembers = db.themeMembers.filter(
      (member) => !(member.themeId === themeId && member.userId === userId),
    );
    return db.themeMembers.length !== before;
  });
  return removed
    ? { ok: true }
    : { ok: false, code: 'MEMBER_NOT_FOUND', message: 'That person no longer has access.' };
}

export function removeInvite(
  themeId: string,
  actor: AuthUser,
  inviteId: string,
): { ok: boolean; code?: string; message?: string } {
  if (!canManage(themeId, actor)) {
    return { ok: false, code: 'OWNER_ONLY', message: 'Only the theme owner can change access.' };
  }
  const removed = mutate((db) => {
    const before = db.themeInvites.length;
    db.themeInvites = db.themeInvites.filter(
      (invite) => !(invite.themeId === themeId && invite.id === inviteId),
    );
    return db.themeInvites.length !== before;
  });
  return removed
    ? { ok: true }
    : { ok: false, code: 'INVITE_NOT_FOUND', message: 'That invitation was already used or cancelled.' };
}
