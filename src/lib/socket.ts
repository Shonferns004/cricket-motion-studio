import type { Socket } from 'socket.io-client';
import { api } from './api';
import { realtime } from './realtime';

/**
 * Outbound helpers. Socket.IO is still the fast local path; when it is not
 * connected, cues fall back to POST /api/graphics/command so the server can
 * persist them to Supabase and fan them out over Realtime.
 */

export function getSocket(): Socket {
  return realtime.socket();
}

export function disconnectSocket() {
  getSocket().disconnect();
}

export interface GraphicCommand {
  themeId: string;
  matchId?: string;
  graphic: string;
  event?: unknown;
  nonce?: number;
  scene?: string;
  source?: string;
}

export function joinOutput(payload: { themeId?: string; matchId?: string; scene?: string }) {
  const socket = getSocket();
  if (!socket.connected) return;
  socket.emit('output:join', payload);
}

export function joinStudio(themeId: string) {
  const socket = getSocket();
  if (!socket.connected) return;
  socket.emit('studio:join', { themeId });
}

export function pushMatch(match: unknown) {
  const socket = getSocket();
  if (!socket.connected) return;
  socket.emit('match:push', { match });
}

export function sendGraphicCommand(payload: GraphicCommand) {
  const socket = getSocket();
  const envelope = { ...payload, source: payload.source ?? 'control' };
  if (socket.connected) {
    socket.emit('graphics:command', envelope);
    return;
  }
  void api.graphicsCommand(envelope).catch(() => {
    /* transport status is surfaced by the connection pill */
  });
}
