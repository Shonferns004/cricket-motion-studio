import { getSupabase } from './supabase';

export interface PresenceMember {
  id: string;
  name: string;
  color: string;
  at: number;
}

/**
 * Who has this theme open right now. Realtime presence is ephemeral and needs
 * no table; it is the collaboration "who is here" signal next to live saves.
 */
export async function joinThemePresence(
  themeId: string,
  me: { id: string; name: string; color: string },
  onChange: (members: PresenceMember[]) => void,
): Promise<() => void> {
  const client = await getSupabase();
  if (!client) return () => {};

  const channel = client.channel(`theme-presence:${themeId}`, {
    config: { presence: { key: me.id } },
  });

  channel.on('presence', { event: 'sync' }, () => {
    const state = channel.presenceState() as Record<string, Array<Record<string, unknown>>>;
    const members = new Map<string, PresenceMember>();
    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        const id = String(entry.user_id ?? entry.id ?? '');
        if (!id) continue;
        members.set(id, {
          id,
          name: String(entry.name ?? 'Teammate'),
          color: String(entry.color ?? '#5b6573'),
          at: Number(entry.at ?? 0),
        });
      }
    }
    onChange([...members.values()]);
  });

  await channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({ user_id: me.id, name: me.name, color: me.color, at: Date.now() });
    }
  });

  return () => {
    void channel.untrack();
    void client.removeChannel(channel);
  };
}
