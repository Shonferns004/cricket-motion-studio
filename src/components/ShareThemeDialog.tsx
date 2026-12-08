import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Eye, PenLine, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { Theme, ThemeMemberRole } from '@/domain/types';
import { api, type ThemeRoster } from '@/lib/api';
import { Button, CopyButton, Input, Modal, Select, toast } from '@/components/ui';
import { initialsOf } from '@/lib/auth';

const ROLE_LABEL: Record<ThemeMemberRole | 'owner', string> = {
  owner: 'Owner',
  editor: 'Editor',
  viewer: 'Viewer',
};

function Avatar({ name, email, color }: { name: string; email?: string; color?: string }) {
  return (
    <span
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[9.5px] font-semibold text-white"
      style={{ background: color || '#5b6573' }}
      aria-hidden
    >
      {initialsOf(name, email)}
    </span>
  );
}

export function ShareThemeDialog({ theme, open, onClose }: { theme: Theme; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [roster, setRoster] = useState<ThemeRoster | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ThemeMemberRole>('editor');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRoster(await api.themeMembers(theme.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the access list.');
    } finally {
      setLoading(false);
    }
  }, [theme.id]);

  useEffect(() => {
    if (open) {
      setEmail('');
      setError('');
      void load();
    }
  }, [open, load]);

  const refresh = async () => {
    await load();
    qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.shareTheme(theme.id, email.trim(), role);
      toast(
        result.invited ? 'Invite saved' : 'Access updated',
        result.invited
          ? `${result.email} will get ${result.role} access when they create an account.`
          : `${result.email} can now open this theme as ${result.role}.`,
        'ok',
      );
      setEmail('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share the theme.');
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(userId: string, next: ThemeMemberRole) {
    setBusy(true);
    try {
      await api.updateThemeMember(theme.id, userId, next);
      toast('Access updated', `Role changed to ${next}.`, 'ok');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update access.');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(userId: string, name: string) {
    setBusy(true);
    try {
      await api.removeThemeMember(theme.id, userId);
      toast('Access removed', `${name} can no longer open this theme.`, 'ok');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove access.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelInvite(inviteId: string, invitedEmail: string) {
    setBusy(true);
    try {
      await api.removeThemeInvite(theme.id, inviteId);
      toast('Invite cancelled', `${invitedEmail} no longer has a pending invite.`, 'ok');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel the invite.');
    } finally {
      setBusy(false);
    }
  }

  const link = `${window.location.origin}/studio/${theme.id}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Share “${theme.name}”`}
      description="Editors can change and save this theme. Viewers can open it read-only. Only the owner manages access."
      width="max-w-[560px]"
    >
      <form onSubmit={invite} className="flex flex-col gap-2">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_112px_auto]">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@studio.tv"
            aria-label="Teammate email"
          />
          <Select value={role} onChange={(e) => setRole(e.target.value as ThemeMemberRole)} aria-label="Access level">
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </Select>
          <Button type="submit" variant="primary" icon={<UserPlus className="h-3.5 w-3.5" />} loading={busy}>
            Share
          </Button>
        </div>
        <p className="text-[10.5px] leading-relaxed text-muted">
          If they have not signed up yet, the invite is held against this email and applied on their first sign-in.
        </p>
      </form>

      {error && (
        <p role="alert" className="mt-3 rounded-[4px] border border-live/30 bg-live/5 px-2.5 py-2 text-[11px] leading-relaxed text-live">
          {error}
        </p>
      )}

      <div className="mt-5 flex items-center justify-between border-b border-ink-700 pb-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">People with access</p>
        <span className="text-[10px] tabular-nums text-muted">
          {loading ? 'Loading…' : `${(roster?.members.length ?? 0) + (roster?.owner ? 1 : 0)} with access`}
        </span>
      </div>

      <div className="divide-y divide-ink-800">
        {roster?.owner && (
          <div className="flex items-center gap-2.5 py-2.5">
            <Avatar name={roster.owner.name} email={roster.owner.email} color={roster.owner.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-paper">{roster.owner.name}</p>
              <p className="truncate text-[10.5px] text-muted">{roster.owner.email}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#a8361f]">
              <ShieldCheck className="h-3 w-3" /> Owner
            </span>
          </div>
        )}

        {roster?.members.map((member) => (
          <div className="flex items-center gap-2.5 py-2.5" key={member.id}>
            <Avatar name={member.name} email={member.email} color={member.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-paper">{member.name}</p>
              <p className="truncate text-[10.5px] text-muted">{member.email}</p>
            </div>
            <Select
              value={member.role}
              onChange={(e) => void changeRole(member.userId, e.target.value as ThemeMemberRole)}
              aria-label={`Access for ${member.name}`}
              className="h-7 w-[104px] text-[10.5px]"
              disabled={busy}
            >
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
            </Select>
            <button
              type="button"
              aria-label={`Remove ${member.name}`}
              onClick={() => void removeMember(member.userId, member.name)}
              className="grid h-7 w-7 place-items-center rounded-[4px] border border-ink-700 text-muted transition-colors hover:border-live/30 hover:bg-live/5 hover:text-live"
              disabled={busy}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {roster?.invites.map((invite) => (
          <div className="flex items-center gap-2.5 py-2.5" key={invite.id}>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-dashed border-ink-600 text-muted">
              <UserPlus className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-paper">{invite.email}</p>
              <p className="text-[10.5px] text-muted">Waiting for them to sign in</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-[3px] border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              {invite.role === 'editor' ? <PenLine className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {ROLE_LABEL[invite.role]}
            </span>
            <button
              type="button"
              onClick={() => void cancelInvite(invite.id, invite.email)}
              className="text-[10.5px] font-medium text-muted hover:text-live"
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        ))}

        {!loading && roster && roster.members.length === 0 && roster.invites.length === 0 && (
          <p className="py-5 text-center text-[11px] text-muted">
            Only you can open this theme right now. Invite a teammate above.
          </p>
        )}
      </div>

      <div className="mt-5 rounded-[4px] border border-ink-700 bg-ink-900 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Theme link</p>
        <div className="mt-1.5 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-select">{link}</code>
          <CopyButton value={link} label="Copy link" />
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
          They still sign in with their own account. Sharing the link does not grant access by itself.
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-ink-700 pt-3">
        <span className="flex items-center gap-1.5 text-[10px] text-muted">
          <Copy className="h-3 w-3" /> Changes land live on their canvas after they open the theme.
        </span>
        <Button variant="secondary" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
