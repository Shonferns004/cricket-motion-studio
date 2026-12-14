export type Archetype = 'neon' | 'royal' | 'stadium' | 'arena';

export type ElementType =
  | 'rect'
  | 'ellipse'
  | 'circle'
  | 'triangle'
  | 'polygon'
  | 'text'
  | 'image'
  | 'svg'
  | 'path'
  | 'line'
  | 'group'
  | 'mask'
  | 'this-over';

/**
 * Logical broadcast layer groups. The renderer draws graphics in this order and
 * the broadcast controller uses the same groups to resolve visibility,
 * suppression and restoration. Values follow the on-air priority table.
 */
export type BroadcastGroup =
  | 'BACKGROUND'
  | 'VIDEO'
  | 'VIDEO_EFFECTS'
  | 'PERSISTENT'
  | 'MATCH_INFORMATION'
  | 'PLAYER_INFORMATION'
  | 'FULLSCREEN'
  | 'EVENT'
  | 'REPLAY'
  | 'SPONSOR'
  | 'TRANSITION'
  | 'EMERGENCY';

export interface GradientStop {
  id: string;
  color: string;
  position: number;
}

export type Paint =
  | { type: 'solid'; color: string }
  | { type: 'linear'; angle: number; stops: GradientStop[] }
  | { type: 'radial'; stops: GradientStop[] };

export interface Stroke {
  id: string;
  color: string;
  width: number;
  dash?: number[];
  opacity?: number;
  inset?: boolean;
}

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

/** Editable vector point in an element's local (0..w, 0..h) coordinate space. */
export interface ShapeNode {
  x: number;
  y: number;
  /** Incoming bezier handle control point, in the same local space. */
  in?: { x: number; y: number };
  /** Outgoing bezier handle control point, in the same local space. */
  out?: { x: number; y: number };
}

export interface Glow {
  blur: number;
  color: string;
  opacity?: number;
}

export interface ElementStyle {
  fill?: Paint;
  strokes?: Stroke[];
  radii?: [number, number, number, number];
  shadow?: Shadow | null;
  glow?: Glow | null;
  blur?: number;
  backdropBlur?: number;
  clipPath?: string;
  blendMode?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: 'normal' | 'italic';
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right';
  textTransform?: 'none' | 'uppercase';
  color?: string;
  padding?: [number, number, number, number];
  whiteSpace?: 'normal' | 'pre-wrap' | 'nowrap';
  textShadow?: string;
  opacity?: number;
}

export interface ThisOverConfig {
  /** How many balls stay visible in the row. Defaults to the current over (6). */
  max?: number;
  /** Chip diameter in px. */
  size?: number;
  /** Space between chips in px. */
  gap?: number;
  align?: 'left' | 'center' | 'right';
  showLabel?: boolean;
  label?: string;
  /** Optional overrides; otherwise the theme accent / live red / amber are used. */
  boundaryColor?: string;
  wicketColor?: string;
  extraColor?: string;
  chipColor?: string;
  chipInk?: string;
}

export interface SceneElement {
  id: string;
  name: string;
  type: ElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  /** Logical draw priority inside the graphic. Defaults to array order. */
  zIndex?: number;
  /** Normalised transform origin (0–1). Defaults to centre. */
  anchorX?: number;
  anchorY?: number;
  /** Static skew in degrees, applied around the anchor point. */
  skewX?: number;
  skewY?: number;
  /** Static non-uniform scale, independent of the uniform animated scale. */
  scaleX?: number;
  scaleY?: number;
  /** Optional broadcast group for nested sub-layers. */
  group?: BroadcastGroup;
  text?: string;
  bind?: string;
  src?: string;
  pathData?: string;
  points?: string;
  role?: string;
  style: ElementStyle;
  /** Live ball-by-ball row used by the `this-over` element. */
  over?: ThisOverConfig;
  /** Editable vector points. When present the element renders from these instead of its primitive shape. */
  nodes?: ShapeNode[];
  /** Whether an edited node outline is closed. */
  pathClosed?: boolean;
  /** Optional visible window in the graphic's local time (seconds). */
  clip?: { start: number; end: number };
  /** When false, live team colour remapping leaves this layer's colours fixed. */
  dynamicColor?: boolean;
  /** Optional data path; the element renders only when the value is truthy. */
  showIf?: string;
  /** Optional animation when the resolved text changes on a live update. */
  liveAnim?: 'none' | 'flash' | 'pop';
  children?: SceneElement[];
  /** Continuous loop animation that keeps running while the layer is on screen. */
  loop?: { kind: 'rotate' | 'pulse' | 'sweep' | 'float' | 'breathe' | 'swing' | 'drift' | 'shimmer' | 'scan' | 'fade' | 'cinematic'; duration: number };
}

export interface Keyframe {
  id: string;
  time: number;
  easing: EasingName;
  props: AnimProps;
}

export interface AnimProps {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rotation?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  skewX?: number;
  skewY?: number;
  opacity?: number;
  blur?: number;
}

export type EasingName =
  | 'power2.out'
  | 'power3.out'
  | 'power4.out'
  | 'power2.in'
  | 'power3.in'
  | 'power4.in'
  | 'power2.inOut'
  | 'back.out(1.7)'
  | 'elastic.out(1,0.5)'
  | 'none'
  | 'steps(4)';

export interface AnimationTrack {
  id: string;
  elementId: string;
  name: string;
  keyframes: Keyframe[];
}

export type GraphicBehavior = 'persistent' | 'one-shot';

/** Full-coverage window used by a transition to hide the video switch. */
export interface CoverageWindow {
  /** Seconds into the graphic when the frame first becomes fully covered. */
  start: number;
  /** Seconds when coverage begins to clear. */
  end: number;
  /** Recommended source-switch instant, normally inside start..end. */
  switchAt: number;
  /** Media source the transition hands over to. */
  source?: 'replay' | 'live';
}

export interface Graphic {
  id: string;
  key: string;
  name: string;
  category: string;
  width: number;
  height: number;
  background: Paint | null;
  elements: SceneElement[];
  animations: AnimationTrack[];
  duration: number;
  fps: number;
  preset: string;
  description?: string;
  /** Constant means hold on screen; one-shot means play, hold, exit, then wait for a new cue. */
  behavior?: GraphicBehavior;
  /** Logical broadcast group. Defaults are derived from the graphic key. */
  group?: BroadcastGroup;
  /** Transition coverage + video switch point. */
  coverage?: CoverageWindow;
}

/** A scheduled item on a show rundown. Omit elementId to schedule the whole graphic. */
export interface RundownClip {
  id: string;
  graphicKey: GraphicKey;
  elementId?: string;
  start: number;
  duration: number;
  label?: string;
}

export interface RundownTrack {
  id: string;
  name: string;
  clips: RundownClip[];
}

export interface Rundown {
  id: string;
  name: string;
  themeId: string;
  matchId?: string;
  duration: number;
  tracks: RundownTrack[];
  createdAt: string;
  updatedAt: string;
}

export interface EntityPalette {
  bg: string;
  bgAlt: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  line: string;
  glow: string;
}

export interface ThemeFonts {
  display: string;
  body: string;
  numeric: string;
}

export interface ThemeDesignTokens {
  radii: { sharp: number; soft: number; pill: number };
  spacing: number[];
  gradients: Array<{ id: string; name: string; paint: Paint }>;
  shadows: Array<{ id: string; name: string; shadow: Shadow }>;
  shapes: string[];
  animation: { fps: number; easing: EasingName; loop: boolean; hold: number };
}

export interface Theme {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  author: string;
  version: string;
  license: 'CC-BY-4.0' | 'Commercial' | 'Extended Commercial';
  price: number;
  status: 'draft' | 'published' | 'archived';
  archetype: Archetype;
  palette: EntityPalette;
  fonts: ThemeFonts;
  tags: string[];
  graphics: Graphic[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  starred?: boolean;
  coverColor?: string;
  designTokens?: ThemeDesignTokens;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  color: string;
  color2: string;
  logo?: string;
}

export interface PlayerStats {
  matches?: number;
  runs?: number;
  average?: number;
  strikeRate?: number;
  wickets?: number;
  economy?: number;
  best?: string;
  fifties?: number;
  hundreds?: number;
}

export interface Player {
  id: string;
  name: string;
  shortName?: string;
  teamId: string;
  role: 'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper';
  country?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  portrait?: string;
  jersey?: number;
  stats?: PlayerStats;
  form?: number[];
}

export interface BatterState {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  onStrike: boolean;
}

export interface BowlerState {
  playerId: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
}

export interface InningsState {
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  balls: number;
  target?: number;
  batters: BatterState[];
  bowler?: BowlerState;
  extras?: number;
  partnershipRuns: number;
  partnershipBalls: number;
  recentBalls: string[];
}

export interface PointsRow {
  position: number;
  teamId: string;
  teamName?: string;
  teamShort?: string;
  teamColor?: string;
  played: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  nrr: string;
  qualified?: boolean;
}

export interface MatchEvent {
  type: string;
  title: string;
  subtitle: string;
  player: string;
  detail: string;
  at: string;
  kicker?: string;
}

export interface MatchState {
  id: string;
  themeId: string;
  tournament: string;
  format: string;
  venue: string;
  city: string;
  date: string;
  status: 'upcoming' | 'live' | 'break' | 'complete';
  statusText: string;
  teams: [Team, Team];
  players: Player[];
  innings: InningsState[];
  currentInnings: number;
  tossWinnerId?: string;
  tossDecision?: 'bat' | 'bowl';
  target?: number;
  result?: string;
  winnerId?: string;
  powerplay?: string;
  featuredPlayerId?: string;
  pointsTable: PointsRow[];
  recentEvents: MatchEvent[];
  lastEvent?: MatchEvent;
  officials?: { umpires: string[]; referee: string; thirdUmpire: string };
  pitchReport?: string;
  scheduleNote?: string;
  updatedAt: string;
}

export const GRAPHIC_KEYS = [
  'scoreboard',
  'compact-scoreboard',
  'replay',
  'replay-in',
  'replay-overlay',
  'replay-out',
  'batting-summary',
  'bowling-summary',
  'player-intro',
  'team-intro',
  'team-compare',
  'playing-xi',
  'points-table',
  'toss',
  'match-result',
  'match-info',
  'event-four',
  'event-six',
  'event-wicket',
  'event-milestone',
  'innings-break',
  'strategic-timeout',
] as const;

export type GraphicKey = (typeof GRAPHIC_KEYS)[number];

export const GRAPHIC_LABELS: Record<GraphicKey, string> = {
  scoreboard: 'Main scoreboard',
  'compact-scoreboard': 'Compact scoreboard',
  replay: 'Replay card (legacy)',
  'replay-in': 'Replay IN transition',
  'replay-overlay': 'Replay overlay',
  'replay-out': 'Replay OUT transition',
  'batting-summary': 'Batting summary',
  'bowling-summary': 'Bowling summary',
  'player-intro': 'Player introduction',
  'team-intro': 'Team introduction',
  'team-compare': 'Team comparison',
  'playing-xi': 'Playing XI',
  'points-table': 'Points table',
  toss: 'Toss',
  'match-result': 'Match result',
  'match-info': 'Match information',
  'event-four': 'FOUR',
  'event-six': 'SIX',
  'event-wicket': 'WICKET',
  'event-milestone': 'Milestone',
  'innings-break': 'Innings break',
  'strategic-timeout': 'Strategic timeout',
};

export type ElementAnimation = AnimationTrack;

export interface AssetRecord {
  id: string;
  name: string;
  kind: 'crest' | 'portrait' | 'background' | 'icon' | 'upload' | 'font';
  src: string;
  tags: string[];
  createdAt: string;
  size?: string;
  license?: string;
}

export interface UserTemplate {
  id: string;
  name: string;
  category: string;
  description?: string;
  graphic: Graphic;
  sourceThemeId?: string;
  createdAt: string;
  updatedAt?: string;
}

/* ------------------------------------------------------------------ */
/* Image-to-theme reconstruction                                       */
/* ------------------------------------------------------------------ */

export type ReferenceKind = GraphicKey | 'unknown';

export interface ReferenceImageRecord {
  id: string;
  name: string;
  kind: ReferenceKind;
  mime: string;
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
}

export interface PaletteSwatch {
  color: string;
  population: number;
  role?: string;
}

export type ReconstructionRegionType =
  | 'background'
  | 'panel'
  | 'section'
  | 'text'
  | 'image'
  | 'accent'
  | 'line'
  | 'icon';

export interface ReconstructionRegion {
  id: string;
  name: string;
  type: ReconstructionRegionType;
  /** Normalised 0–1 in reference space. */
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string;
  confidence: number;
  inferred: boolean;
}

export interface ReconstructionStyle {
  background: 'dark' | 'light' | 'transparent';
  cornerStyle: 'sharp' | 'soft' | 'pill';
  density: 'compact' | 'balanced' | 'spacious';
  alignment: 'left' | 'center' | 'right';
  typography: 'condensed' | 'geometric' | 'editorial' | 'technical' | 'stencil';
  hasGradient: boolean;
  hasPhoto: boolean;
  accentBars: number;
}

export interface ReconstructionPlan {
  id: string;
  referenceId: string;
  graphicKey: ReferenceKind;
  themeName: string;
  tagline: string;
  description: string;
  canvas: { width: number; height: number };
  palette: EntityPalette;
  fonts: ThemeFonts;
  style: ReconstructionStyle;
  regions: ReconstructionRegion[];
  components: string[];
  animationNotes: string;
  inferred: string[];
  confidence: number;
  provider: string;
}

export type AiVisionProvider = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'opencode';

export interface ReferenceAnalysis {
  id: string;
  referenceId: string;
  kind: ReferenceKind;
  width: number;
  height: number;
  palette: EntityPalette;
  swatches: PaletteSwatch[];
  fonts: ThemeFonts;
  style: ReconstructionStyle;
  regions: ReconstructionRegion[];
  components: string[];
  inferred: string[];
  confidence: number;
  provider: AiVisionProvider | 'heuristic' | 'manual';
  notes: string[];
  plan: ReconstructionPlan;
}

export interface ReconstructionGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

export interface ReconstructionOptions {
  themeName: string;
  tagline: string;
  canvasWidth: number;
  canvasHeight: number;
  fontPairing: string;
  palette: EntityPalette;
  geometry: ReconstructionGeometry;
  scoreboardLayout?: 'auto' | 'segmented' | 'split' | 'simple';
  reconstructionMode?: 'vector' | 'exact-ticker';
  exactImage?: string;
  exactAspect?: number;
}

export interface VisionInsight {
  provider: AiVisionProvider | 'manual';
  palette?: Partial<EntityPalette>;
  fonts?: Partial<ThemeFonts>;
  style?: Partial<ReconstructionStyle>;
  regions?: ReconstructionRegion[];
  components?: string[];
  themeName?: string;
  tagline?: string;
  description?: string;
  animationNotes?: string;
  inferred?: string[];
  notes?: string[];
  confidence?: number;
}

export interface ReconstructionCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
  level: 'error' | 'warning' | 'info';
}

export interface ReconstructionPackageSummary {
  ok: boolean;
  filename: string;
  size: number;
  errorCount: number;
  warningCount: number;
  checks: ReconstructionCheck[];
}

export interface ReconstructionSession {
  id: string;
  name: string;
  status: 'draft' | 'analyzed' | 'generated' | 'validated' | 'exported' | 'failed';
  step: number;
  references: ReferenceImageRecord[];
  analyses: ReferenceAnalysis[];
  options?: ReconstructionOptions;
  themeId?: string;
  theme?: Theme;
  packageSummary?: ReconstructionPackageSummary;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Listing {
  id: string;
  themeId: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  category: string;
  price: number;
  license: Theme['license'];
  author: string;
  authorId: string;
  rating: number;
  ratingCount: number;
  sales: number;
  featured?: boolean;
  status: 'draft' | 'published' | 'unlisted';
  version: string;
  previews: string[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  listingId: string;
  author: string;
  rating: number;
  body: string;
  createdAt: string;
}

export interface Purchase {
  id: string;
  listingId: string;
  themeId: string;
  buyerId: string;
  buyerName: string;
  price: number;
  license: string;
  status: 'demo' | 'pending' | 'paid';
  createdAt: string;
}

export interface LicenseRecord {
  id: string;
  purchaseId: string;
  listingId: string;
  key: string;
  licensee: string;
  scope: string;
  issuedAt: string;
}

export interface ExportRecord {
  id: string;
  themeId: string;
  themeName: string;
  version: string;
  filename: string;
  createdAt: string;
  size: string;
}

export interface ThemeVersion {
  id: string;
  themeId: string;
  version: string;
  createdAt: string;
  notes: string;
  snapshot: Theme;
}

export interface StudioProfile {
  id: string;
  email: string;
  name: string;
  color: string;
  createdAt: string;
  lastSeenAt: string;
}

export type ThemeRole = 'owner' | 'editor' | 'viewer';
export type ThemeMemberRole = 'editor' | 'viewer';

export interface ThemeOwner {
  id: string;
  themeId: string;
  ownerId: string;
  createdAt: string;
}

export interface ThemeMember {
  id: string;
  themeId: string;
  userId: string;
  role: ThemeMemberRole;
  email: string;
  name: string;
  addedBy: string;
  createdAt: string;
}

export interface ThemeInvite {
  id: string;
  themeId: string;
  email: string;
  role: ThemeMemberRole;
  invitedBy: string;
  createdAt: string;
}

export interface ThemeAccess {
  role: ThemeRole;
  source: 'owned' | 'shared' | 'library';
  ownerName?: string;
  memberCount?: number;
}

export interface StudioDB {
  themes: Theme[];
  versions: ThemeVersion[];
  listings: Listing[];
  reviews: Review[];
  purchases: Purchase[];
  licenses: LicenseRecord[];
  matches: MatchState[];
  assets: AssetRecord[];
  exports: ExportRecord[];
  templates: UserTemplate[];
  reconstructions: ReconstructionSession[];
  rundowns: Rundown[];
  profiles: StudioProfile[];
  themeOwners: ThemeOwner[];
  themeMembers: ThemeMember[];
  themeInvites: ThemeInvite[];
  settings: Record<string, unknown>;
}
