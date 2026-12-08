import { io, type Socket } from 'socket.io-client';
import type { Theme } from '@/domain/types';
import { api } from './api';
import { getAccessToken } from './authToken';
import { getSupabase, loadRealtimeConfig, resetRealtimeConfig, type RealtimeConfig } from './supabase';

/**
 * One event bus over two transports.
 *
 *  - Supabase Realtime (postgres_changes on public.studio_events) is the
 *    primary bus whenever the server has SUPABASE_URL + SUPABASE_ANON_KEY.
 *    It survives refreshes, reaches remote OBS machines and does not depend on
 *    a sticky websocket session.
 *  - Socket.IO stays connected as the local low-latency path and as a complete
 *    fallback when Supabase is not configured.
 *
 * Both deliver the same topics, so the bus deduplicates by nonce/updatedAt and
 * enforces match ordering. Components subscribe here, never to a transport.
 */

export type RealtimeState = 'connecting' | 'online' | 'offline';
export type RealtimeMode = 'supabase' | 'socket';

type Handler = (payload: any) => void;

const TOPICS = ['match:update', 'theme:update', 'graphics:command', 'data:invalidate'] as const;
const DEDUPE_TTL = 8_000;

class RealtimeBus {
  private handlers = new Map<string, Set<Handler>>();
  private stateHandlers = new Set<(state: RealtimeState) => void>();
  private seen = new Map<string, number>();
  private inflightThemes = new Set<string>();
  private matchStamps = new Map<string, string>();
  private socketInstance: Socket | null = null;
  private channel: ReturnType<NonNullable<Awaited<ReturnType<typeof getSupabase>>>['channel']> | null = null;
  private started = false;
  private config: RealtimeConfig | null = null;
  private socketOnline = false;
  private supabaseOnline = false;

  mode: RealtimeMode = 'socket';
  state: RealtimeState = 'connecting';
  detail = 'Socket.IO';

  /** Idempotent: safe to call from main.tsx, effects or route guards. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;

    const socket = this.ensureSocket();
    socket.connect();

    const config = await loadRealtimeConfig();
    this.config = config;
    if (!config.enabled) {
      this.mode = 'socket';
      this.detail = 'Socket.IO';
      this.refreshState();
      return;
    }

    const client = await getSupabase();
    if (!client) {
      this.mode = 'socket';
      this.detail = config.reason ? `Socket.IO · ${config.reason}` : 'Socket.IO';
      this.refreshState();
      return;
    }

    this.mode = 'supabase';
    this.detail = `Supabase Realtime · ${config.channel}`;
    this.channel = client
      .channel(config.channel, { config: { broadcast: { self: false } } })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: config.table },
        (payload) => {
          const row = payload.new as { topic?: string; payload?: unknown } | undefined;
          if (!row?.topic) return;
          if (!(TOPICS as readonly string[]).includes(row.topic)) return;
          this.handleRemote(row.topic, row.payload);
        },
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          this.supabaseOnline = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          this.supabaseOnline = false;
        }
        this.refreshState();
      });
  }

  /** The underlying Socket.IO client, used for room joins and presence pings. */
  socket(): Socket {
    return this.ensureSocket();
  }

  on(event: string, handler: Handler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return () => set?.delete(handler);
  }

  onState(handler: (state: RealtimeState) => void): () => void {
    this.stateHandlers.add(handler);
    handler(this.state);
    return () => this.stateHandlers.delete(handler);
  }

  private ensureSocket(): Socket {
    if (this.socketInstance) return this.socketInstance;
    this.socketInstance = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    this.socketInstance.on('connect', () => {
      this.socketOnline = true;
      this.refreshState();
    });
    this.socketInstance.on('disconnect', () => {
      this.socketOnline = false;
      this.refreshState();
    });
    this.socketInstance.on('connect_error', () => {
      this.socketOnline = false;
      this.refreshState();
    });
    for (const topic of TOPICS) {
      this.socketInstance.on(topic, (payload: unknown) => {
        if (topic === 'theme:update') this.handleRemote(topic, payload);
        else this.receive(topic, payload);
      });
    }
    return this.socketInstance;
  }

  private refreshState(): void {
    const next: RealtimeState = this.socketOnline || this.supabaseOnline ? 'online' : this.started ? 'offline' : 'connecting';
    if (next === this.state) return;
    this.state = next;
    this.stateHandlers.forEach((handler) => handler(next));
  }

  private handleRemote(topic: string, payload: unknown): void {
    if (topic === 'theme:update') {
      void this.refreshTheme(payload as { id?: string; themeId?: string; updatedAt?: string });
      return;
    }
    this.receive(topic, payload);
  }

  /**
   * Supabase publishes a compact `{ id, updatedAt }` invalidation instead of a
   * multi-megabyte theme document, so outputs fetch the current document.
   */
  private async refreshTheme(payload: { id?: string; themeId?: string; updatedAt?: string; actor?: { id?: string; name?: string } } | null): Promise<void> {
    if (!payload) return;
    if (Array.isArray((payload as unknown as Theme).graphics)) {
      this.receive('theme:update', payload);
      return;
    }
    const id = payload.id ?? payload.themeId;
    if (!id || this.inflightThemes.has(id)) return;
    this.inflightThemes.add(id);
    try {
      const theme = getAccessToken() ? await api.theme(id) : await api.outputTheme(id);
      this.receive('theme:update', payload.actor ? { ...theme, actor: payload.actor } : theme);
    } catch {
      /* theme deleted or API unreachable; next update will retry */
    } finally {
      this.inflightThemes.delete(id);
    }
  }

  private receive(topic: string, payload: any): void {
    if (payload == null) return;

    if (topic === 'match:update') {
      const id = String(payload.id ?? '');
      const stamp = String(payload.updatedAt ?? '');
      if (id && stamp) {
        const previous = this.matchStamps.get(id);
        if (previous && stamp < previous) return;
        this.matchStamps.set(id, stamp);
        if (!this.first(`match:${id}:${stamp}`)) return;
      }
    }

    if (topic === 'graphics:command') {
      if (payload.nonce != null) {
        const key = `cmd:${payload.nonce}:${payload.themeId ?? ''}:${payload.graphic ?? ''}`;
        if (!this.first(key)) return;
      }
    }

    if (topic === 'theme:update') {
      const key = `theme:${payload.id ?? payload.slug ?? ''}:${payload.updatedAt ?? ''}`;
      if (!this.first(key)) return;
    }

    this.dispatch(topic, payload);
  }

  private first(key: string, ttl = DEDUPE_TTL): boolean {
    const now = Date.now();
    const previous = this.seen.get(key);
    if (previous && now - previous < ttl) return false;
    this.seen.set(key, now);
    if (this.seen.size > 400) {
      for (const [entry, at] of this.seen) {
        if (now - at > ttl) this.seen.delete(entry);
      }
    }
    return true;
  }

  private dispatch(topic: string, payload: unknown): void {
    this.handlers.get(topic)?.forEach((handler) => {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[realtime] handler for ${topic} failed`, err);
      }
    });
  }

  /** Reconnect with a fresh config, e.g. after env changes on the server. */
  async restart(): Promise<void> {
    this.channel?.unsubscribe();
    this.channel = null;
    this.started = false;
    this.socketOnline = false;
    this.supabaseOnline = false;
    this.state = 'connecting';
    resetRealtimeConfig();
    await this.start();
  }

  get status() {
    return {
      mode: this.mode,
      state: this.state,
      detail: this.detail,
      supabase: Boolean(this.config?.enabled),
    };
  }
}

export const realtime = new RealtimeBus();

export function onRealtime(event: string, handler: Handler): () => void {
  return realtime.on(event, handler);
}

export function onRealtimeState(handler: (state: RealtimeState) => void): () => void {
  return realtime.onState(handler);
}
