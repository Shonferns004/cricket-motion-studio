import type { BroadcastGroup, Graphic, GraphicKey } from './types';
import { GRAPHIC_KEYS, GRAPHIC_LABELS } from './types';

/* ------------------------------------------------------------------ */
/* Layer hierarchy                                                     */
/* ------------------------------------------------------------------ */

/**
 * On-air compositing order, bottom to top. Video layers live in the external
 * video compositor; the HTML renderer stays transparent wherever footage shows.
 */
export const BROADCAST_Z: Record<BroadcastGroup, number> = {
  BACKGROUND: 0,
  VIDEO: 100,
  VIDEO_EFFECTS: 300,
  PERSISTENT: 400,
  MATCH_INFORMATION: 500,
  PLAYER_INFORMATION: 600,
  FULLSCREEN: 700,
  EVENT: 800,
  REPLAY: 900,
  SPONSOR: 1000,
  TRANSITION: 1100,
  EMERGENCY: 1200,
};

export const BROADCAST_GROUP_LABEL: Record<BroadcastGroup, string> = {
  BACKGROUND: 'Background',
  VIDEO: 'Live video',
  VIDEO_EFFECTS: 'Video effects',
  PERSISTENT: 'Persistent graphics',
  MATCH_INFORMATION: 'Match information',
  PLAYER_INFORMATION: 'Player graphics',
  FULLSCREEN: 'Full-screen graphics',
  EVENT: 'Event graphics',
  REPLAY: 'Replay graphics',
  SPONSOR: 'Sponsor graphics',
  TRANSITION: 'Broadcast transitions',
  EMERGENCY: 'Emergency graphics',
};

/** Ordered bottom → top, matching the production layer table. */
export const BROADCAST_ORDER: BroadcastGroup[] = (
  Object.entries(BROADCAST_Z) as Array<[BroadcastGroup, number]>
)
  .sort((a, b) => a[1] - b[1])
  .map(([group]) => group);

/** Which group every built-in graphic belongs to. */
export const GRAPHIC_GROUP: Record<GraphicKey, BroadcastGroup> = {
  scoreboard: 'PERSISTENT',
  'compact-scoreboard': 'PERSISTENT',
  replay: 'REPLAY',
  'replay-in': 'TRANSITION',
  'replay-overlay': 'REPLAY',
  'replay-out': 'TRANSITION',
  'batting-summary': 'FULLSCREEN',
  'bowling-summary': 'FULLSCREEN',
  'player-intro': 'PLAYER_INFORMATION',
  'team-intro': 'PLAYER_INFORMATION',
  'team-compare': 'PLAYER_INFORMATION',
  'playing-xi': 'FULLSCREEN',
  'points-table': 'FULLSCREEN',
  toss: 'FULLSCREEN',
  'match-result': 'FULLSCREEN',
  'match-info': 'MATCH_INFORMATION',
  'event-four': 'EVENT',
  'event-six': 'EVENT',
  'event-wicket': 'EVENT',
  'event-milestone': 'EVENT',
  'innings-break': 'FULLSCREEN',
  'strategic-timeout': 'FULLSCREEN',
};

/** Key → group for a custom template. Unknown keys stay in the persistent layer. */
export function groupForGraphic(graphic: Pick<Graphic, 'key' | 'group'>): BroadcastGroup {
  return graphic.group ?? GRAPHIC_GROUP[graphic.key as GraphicKey] ?? 'PERSISTENT';
}

export function priorityFor(graphic: Pick<Graphic, 'key' | 'group'>): number {
  return BROADCAST_Z[groupForGraphic(graphic)];
}

/* ------------------------------------------------------------------ */
/* Declarations + conflict management                                  */
/* ------------------------------------------------------------------ */

export type DurationPolicy =
  | 'persistent'
  | 'fixed'
  | 'animation'
  | 'manual'
  | 'external'
  | 'video';

export type QueuePolicy = 'replace' | 'append' | 'queue';

export interface BroadcastDeclaration {
  id: string;
  group: BroadcastGroup;
  priority: number;
  /** Exclusive graphics hide every lower layer while active. */
  exclusive: boolean;
  suppresses: BroadcastGroup[];
  compatible: BroadcastGroup[];
  durationPolicy: DurationPolicy;
  restorePreviousGraphics: boolean;
  interruptible: boolean;
  queue: QueuePolicy;
}

const GROUP_POLICY: Record<
  BroadcastGroup,
  Pick<BroadcastDeclaration, 'exclusive' | 'suppresses' | 'durationPolicy' | 'restorePreviousGraphics' | 'interruptible' | 'queue'>
> = {
  BACKGROUND: { exclusive: false, suppresses: [], durationPolicy: 'persistent', restorePreviousGraphics: false, interruptible: true, queue: 'replace' },
  VIDEO: { exclusive: false, suppresses: [], durationPolicy: 'external', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  VIDEO_EFFECTS: { exclusive: false, suppresses: [], durationPolicy: 'animation', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  PERSISTENT: { exclusive: false, suppresses: [], durationPolicy: 'persistent', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  MATCH_INFORMATION: { exclusive: false, suppresses: ['PLAYER_INFORMATION'], durationPolicy: 'animation', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  PLAYER_INFORMATION: { exclusive: false, suppresses: [], durationPolicy: 'animation', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  FULLSCREEN: { exclusive: true, suppresses: ['PERSISTENT', 'MATCH_INFORMATION', 'PLAYER_INFORMATION', 'EVENT'], durationPolicy: 'animation', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  EVENT: { exclusive: false, suppresses: [], durationPolicy: 'animation', restorePreviousGraphics: true, interruptible: true, queue: 'replace' },
  REPLAY: { exclusive: false, suppresses: ['EVENT'], durationPolicy: 'external', restorePreviousGraphics: true, interruptible: false, queue: 'replace' },
  SPONSOR: { exclusive: false, suppresses: [], durationPolicy: 'external', restorePreviousGraphics: true, interruptible: true, queue: 'append' },
  TRANSITION: {
    exclusive: true,
    suppresses: ['PERSISTENT', 'MATCH_INFORMATION', 'PLAYER_INFORMATION', 'FULLSCREEN', 'EVENT', 'REPLAY', 'SPONSOR'],
    durationPolicy: 'animation',
    restorePreviousGraphics: true,
    interruptible: false,
    queue: 'replace',
  },
  EMERGENCY: {
    exclusive: true,
    suppresses: BROADCAST_ORDER.filter((group) => group !== 'EMERGENCY'),
    durationPolicy: 'manual',
    restorePreviousGraphics: true,
    interruptible: false,
    queue: 'replace',
  },
};

export function declarationFor(graphic: Pick<Graphic, 'key' | 'group'>): BroadcastDeclaration {
  const group = groupForGraphic(graphic);
  const policy = GROUP_POLICY[group];
  return {
    id: graphic.key,
    group,
    priority: BROADCAST_Z[group],
    compatible: BROADCAST_ORDER.filter((candidate) => canCoexist(group, candidate)),
    ...policy,
  };
}

/** A transition must never sit on top of an event, and vice versa. */
export function canCoexist(a: BroadcastGroup, b: BroadcastGroup): boolean {
  if (a === b) return true;
  const pa = GROUP_POLICY[a];
  const pb = GROUP_POLICY[b];
  if (pa.exclusive && pa.suppresses.includes(b)) return false;
  if (pb.exclusive && pb.suppresses.includes(a)) return false;
  return true;
}

export interface LayerPlan {
  visible: Array<{ graphic: Graphic; group: BroadcastGroup; priority: number }>;
  suppressed: Array<{ graphic: Graphic; group: BroadcastGroup; priority: number; reason: string }>;
}

/**
 * Resolve a set of active graphics into what can actually be on air. Highest
 * priority wins; exclusive groups suppress their declared children. Emergency
 * always overrides everything.
 */
export function resolveLayerPlan(active: Graphic[]): LayerPlan {
  const sorted = [...active].sort((a, b) => priorityFor(b) - priorityFor(a));
  const visible: LayerPlan['visible'] = [];
  const suppressed: LayerPlan['suppressed'] = [];
  const blocked = new Map<BroadcastGroup, string>();

  for (const graphic of sorted) {
    const group = groupForGraphic(graphic);
    if (group === 'EMERGENCY') {
      visible.push({ graphic, group, priority: BROADCAST_Z[group] });
      continue;
    }
    const reason = blocked.get(group);
    if (reason) {
      suppressed.push({ graphic, group, priority: BROADCAST_Z[group], reason });
      continue;
    }
    visible.push({ graphic, group, priority: BROADCAST_Z[group] });
    if (group === 'TRANSITION') {
      for (const child of GROUP_POLICY.TRANSITION.suppresses) {
        if (child !== group) blocked.set(child, `Suppressed by ${graphic.name}`);
      }
    }
  }

  return {
    visible: visible.sort((a, b) => a.priority - b.priority),
    suppressed,
  };
}

/* ------------------------------------------------------------------ */
/* Visibility matrix                                                   */
/* ------------------------------------------------------------------ */

export type BroadcastState = 'live' | 'event' | 'replay-in' | 'replay-active' | 'replay-out' | 'emergency';

export type VisibilityRule =
  | 'on'
  | 'off'
  | 'optional'
  | 'configurable'
  | 'suppressed'
  | 'until-switch'
  | 'after-switch'
  | 'until-covered'
  | 'restore'
  | 'override';

export const BROADCAST_STATES: BroadcastState[] = ['live', 'event', 'replay-in', 'replay-active', 'replay-out', 'emergency'];

export const BROADCAST_STATE_LABEL: Record<BroadcastState, string> = {
  live: 'Live',
  event: 'Event animation',
  'replay-in': 'Replay IN',
  'replay-active': 'Replay active',
  'replay-out': 'Replay OUT',
  emergency: 'Emergency',
};

export const VISIBILITY_MATRIX: Record<BroadcastGroup, Record<BroadcastState, VisibilityRule>> = {
  BACKGROUND: { live: 'on', event: 'on', 'replay-in': 'on', 'replay-active': 'on', 'replay-out': 'on', emergency: 'on' },
  VIDEO: { live: 'on', event: 'on', 'replay-in': 'until-switch', 'replay-active': 'off', 'replay-out': 'after-switch', emergency: 'override' },
  VIDEO_EFFECTS: { live: 'off', event: 'off', 'replay-in': 'configurable', 'replay-active': 'optional', 'replay-out': 'configurable', emergency: 'override' },
  PERSISTENT: { live: 'on', event: 'configurable', 'replay-in': 'configurable', 'replay-active': 'optional', 'replay-out': 'restore', emergency: 'override' },
  MATCH_INFORMATION: { live: 'optional', event: 'optional', 'replay-in': 'suppressed', 'replay-active': 'suppressed', 'replay-out': 'restore', emergency: 'override' },
  PLAYER_INFORMATION: { live: 'optional', event: 'optional', 'replay-in': 'suppressed', 'replay-active': 'optional', 'replay-out': 'restore', emergency: 'override' },
  FULLSCREEN: { live: 'optional', event: 'suppressed', 'replay-in': 'suppressed', 'replay-active': 'suppressed', 'replay-out': 'suppressed', emergency: 'override' },
  EVENT: { live: 'off', event: 'on', 'replay-in': 'suppressed', 'replay-active': 'suppressed', 'replay-out': 'suppressed', emergency: 'override' },
  REPLAY: { live: 'off', event: 'off', 'replay-in': 'until-covered', 'replay-active': 'on', 'replay-out': 'until-covered', emergency: 'override' },
  SPONSOR: { live: 'optional', event: 'optional', 'replay-in': 'configurable', 'replay-active': 'optional', 'replay-out': 'configurable', emergency: 'override' },
  TRANSITION: { live: 'off', event: 'off', 'replay-in': 'on', 'replay-active': 'off', 'replay-out': 'on', emergency: 'override' },
  EMERGENCY: { live: 'override', event: 'override', 'replay-in': 'override', 'replay-active': 'override', 'replay-out': 'override', emergency: 'override' },
};

export function visibilityFor(group: BroadcastGroup, state: BroadcastState): VisibilityRule {
  return VISIBILITY_MATRIX[group]?.[state] ?? 'optional';
}

/** Groups that should be mounted for a state, in draw order. */
export function visibleGroupsFor(state: BroadcastState, config: Partial<Record<BroadcastGroup, boolean>> = {}): BroadcastGroup[] {
  return BROADCAST_ORDER.filter((group) => {
    if (group === 'BACKGROUND' || group === 'EMERGENCY') return true;
    if (config[group] != null) return config[group];
    const rule = visibilityFor(group, state);
    return rule === 'on' || rule === 'optional' || rule === 'configurable' || rule === 'restore' || rule === 'until-switch' || rule === 'after-switch' || rule === 'until-covered' || rule === 'override';
  });
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

export type GraphicLifecycle =
  | 'UNLOADED'
  | 'PRELOADING'
  | 'READY'
  | 'ENTERING'
  | 'VISIBLE'
  | 'EXITING'
  | 'HIDDEN'
  | 'ERROR';

export const LIFECYCLE_STEPS: GraphicLifecycle[] = [
  'UNLOADED',
  'PRELOADING',
  'READY',
  'ENTERING',
  'VISIBLE',
  'EXITING',
  'HIDDEN',
];

export function nextLifecycle(current: GraphicLifecycle, event: 'load' | 'ready' | 'enter' | 'shown' | 'exit' | 'hidden' | 'error'): GraphicLifecycle {
  const table: Partial<Record<GraphicLifecycle, Partial<Record<typeof event, GraphicLifecycle>>>> = {
    UNLOADED: { load: 'PRELOADING', error: 'ERROR' },
    PRELOADING: { ready: 'READY', error: 'ERROR' },
    READY: { enter: 'ENTERING', error: 'ERROR' },
    ENTERING: { shown: 'VISIBLE', error: 'ERROR' },
    VISIBLE: { exit: 'EXITING', error: 'ERROR' },
    EXITING: { hidden: 'HIDDEN', error: 'ERROR' },
    HIDDEN: { load: 'PRELOADING', enter: 'ENTERING', error: 'ERROR' },
    ERROR: { load: 'PRELOADING' },
  };
  return table[current]?.[event] ?? current;
}

/* ------------------------------------------------------------------ */
/* Replay control contract                                             */
/* ------------------------------------------------------------------ */

export type ReplayPhase =
  | 'idle'
  | 'preparing'
  | 'suppressing'
  | 'replay-in'
  | 'covered-in'
  | 'switching-to-replay'
  | 'replay-active'
  | 'replay-out'
  | 'covered-out'
  | 'switching-to-live'
  | 'restoring'
  | 'live'
  | 'error';

export type ReplayEvent =
  | 'request'
  | 'source-ready'
  | 'graphics-suppressed'
  | 'in-complete'
  | 'coverage-reached'
  | 'switch-ack'
  | 'overlay-ready'
  | 'playback-ended'
  | 'out-complete'
  | 'live-ack'
  | 'restored'
  | 'cancel'
  | 'error'
  | 'hold-timeout';

const REPLAY_TRANSITIONS: Record<ReplayPhase, Partial<Record<ReplayEvent, ReplayPhase>>> = {
  idle: { request: 'preparing' },
  preparing: { 'source-ready': 'suppressing', error: 'error' },
  suppressing: { 'graphics-suppressed': 'replay-in' },
  'replay-in': { 'in-complete': 'covered-in', 'coverage-reached': 'covered-in', cancel: 'restoring' },
  'covered-in': { 'switch-ack': 'switching-to-replay', 'hold-timeout': 'switching-to-replay' },
  'switching-to-replay': { 'overlay-ready': 'replay-active' },
  'replay-active': { 'playback-ended': 'replay-out' },
  'replay-out': { 'out-complete': 'covered-out', 'coverage-reached': 'covered-out' },
  'covered-out': { 'live-ack': 'switching-to-live', 'hold-timeout': 'switching-to-live' },
  'switching-to-live': { restored: 'live' },
  restoring: { restored: 'live' },
  live: { request: 'preparing' },
  error: { request: 'preparing' },
};

export function nextReplayPhase(phase: ReplayPhase, event: ReplayEvent): ReplayPhase {
  return REPLAY_TRANSITIONS[phase]?.[event] ?? phase;
}

export interface ReplayTiming {
  /** Seconds into Replay IN when the frame is fully covered. */
  coverageIn: number;
  /** Seconds into Replay IN when coverage starts to clear. */
  revealIn: number;
  /** Recommended IN cut point, inside the coverage window. */
  switchToReplay: number;
  /** Seconds into Replay OUT when the frame is fully covered. */
  coverageOut: number;
  /** Seconds into Replay OUT when live is revealed again. */
  revealOut: number;
  /** Recommended OUT cut point. */
  switchToLive: number;
  /** How long the controller holds coverage waiting for an external ack. */
  holdMs: number;
}

export const REPLAY_TIMING: ReplayTiming = {
  coverageIn: 0.95,
  revealIn: 2.45,
  switchToReplay: 1.4,
  coverageOut: 0.3,
  revealOut: 1.55,
  switchToLive: 0.8,
  holdMs: 2500,
};

/** OBS scene description surfaced in the UI and docs. */
export const OBS_SCENE_TREE: Array<{ label: string; group: BroadcastGroup; note: string }> = [
  { label: 'Emergency Graphics', group: 'EMERGENCY', note: 'Always topmost, manual dismissal' },
  { label: 'Transition Browser Source', group: 'TRANSITION', note: 'Replay IN / OUT, scene wipes' },
  { label: 'Replay Graphics Browser Source', group: 'REPLAY', note: 'Transparent replay label + indicator' },
  { label: 'Sponsor Graphics Browser Source', group: 'SPONSOR', note: 'Logos and sponsor rotations' },
  { label: 'Event Graphics Browser Source', group: 'EVENT', note: 'FOUR / SIX / WICKET bursts' },
  { label: 'Match Graphics Browser Source', group: 'MATCH_INFORMATION', note: 'Partnership, stats, match info' },
  { label: 'Player Graphics Browser Source', group: 'PLAYER_INFORMATION', note: 'Batter / bowler / team reveals' },
  { label: 'Persistent Scoreboard Browser Source', group: 'PERSISTENT', note: 'Scoreboard and ticker' },
  { label: 'Replay Video Source', group: 'VIDEO', note: 'Recorded footage, switch target' },
  { label: 'Live Camera Source', group: 'VIDEO', note: 'Live camera feed' },
  { label: 'Fallback Background', group: 'BACKGROUND', note: 'Colour or stadium plate' },
];

/* ------------------------------------------------------------------ */
/* Helpers for UI                                                      */
/* ------------------------------------------------------------------ */

export const BROADCAST_GRAPHIC_KEYS: GraphicKey[] = GRAPHIC_KEYS.filter((key) =>
  ['TRANSITION', 'REPLAY'].includes(GRAPHIC_GROUP[key]),
);

export function groupSummary(): Array<{ group: BroadcastGroup; label: string; z: number; graphics: GraphicKey[] }> {
  return BROADCAST_ORDER.map((group) => ({
    group,
    label: BROADCAST_GROUP_LABEL[group],
    z: BROADCAST_Z[group],
    graphics: GRAPHIC_KEYS.filter((key) => GRAPHIC_GROUP[key] === group),
  }));
}

export function graphicLabel(key: string): string {
  return GRAPHIC_LABELS[key as GraphicKey] ?? key;
}
