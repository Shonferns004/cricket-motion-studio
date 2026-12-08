import type { MatchEvent } from './types';

const EVENT_COPY: Record<string, { type: string; title: string; subtitle: string; detail: string; kicker: string }> = {
  four: { type: 'FOUR', title: 'FOUR', subtitle: 'Cracked through the gap', detail: 'Boundary · 18.2', kicker: 'BOUNDARY · 4 RUNS' },
  six: { type: 'SIX', title: 'SIX', subtitle: 'Launched over long-on', detail: 'Maximum · 18.2', kicker: 'MAXIMUM · 6 RUNS' },
  wicket: { type: 'WICKET', title: 'WICKET', subtitle: 'Timber. The crowd erupts.', detail: 'Wicket · 18.2', kicker: 'BREAKTHROUGH' },
  milestone: { type: 'MILESTONE', title: 'MILESTONE', subtitle: 'A knock to remember', detail: 'Fifty · 38 balls', kicker: 'MILESTONE UNLOCKED' },
};

export function eventPreview(key: string, base?: Partial<MatchEvent>): MatchEvent {
  const kind = key.replace('event-', '');
  const copy = EVENT_COPY[kind] ?? EVENT_COPY.four;
  return {
    type: copy.type,
    title: copy.title,
    subtitle: copy.subtitle,
    player: base?.player ?? 'Arjun Rehan',
    detail: copy.detail,
    kicker: copy.kicker,
    at: base?.at ?? new Date().toISOString(),
  };
}

export function designView(key: string, view: Record<string, unknown>): Record<string, unknown> {
  if (!key.startsWith('event-')) return view;
  const base = (view.event as Partial<MatchEvent> | undefined) ?? undefined;
  return { ...view, event: { ...(view.event as object), ...eventPreview(key, base) } };
}
