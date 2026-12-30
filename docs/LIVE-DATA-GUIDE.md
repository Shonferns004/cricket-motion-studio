# Live Data, Commands & Template Reference

**Cricket Motion Studio** — every command you can send to put real match data on air, every field each template reads, and how to feed it from the **Crick-App (ActiScore) backend**.

> Current local setup: Studio UI `http://localhost:5173` · Studio API `http://localhost:8787` · PostgreSQL `win-13itdvn82hk.tail703dea.ts.net:5432/cricket_studio` (direct, `STUDIO_AUTH=off`, realtime over Socket.IO).
> Crick-App (ActiScore) backend: `https://ticker.acticossportsandevents.com` (local dev `http://localhost:4000`).

---

## Contents

1. [How real data reaches a template](#1-how-real-data-reaches-a-template)
2. [Conventions — ids, URLs, envelopes](#2-conventions--ids-urls-envelopes)
3. [Studio REST commands](#3-studio-rest-commands)
4. [Studio Socket.IO commands](#4-studio-socketio-commands)
5. [Output page — URL, postMessage, replay cues](#5-output-page--url-postmessage-replay-cues)
6. [MatchState — the data you send](#6-matchstate--the-data-you-send)
7. [Recipes — add balls, change player names, and every other real thing](#7-recipes--add-balls-change-player-names-and-every-other-real-thing)
8. [Binding language](#8-binding-language)
9. [matchView path reference (every token)](#9-matchview-path-reference-every-token)
10. [Template-by-template reference (all 22 graphics)](#10-template-by-template-reference-all-22-graphics)
11. [Reusable blocks & the live ticker](#11-reusable-blocks--the-live-ticker)
12. [Crick-App (ActiScore) backend — data & every command](#12-crick-app-actiscore-backend--data--every-command)
13. [Crick-App → Studio mapping & bridge](#13-crick-app--studio-mapping--bridge)
14. [Cheat sheet](#14-cheat-sheet)

---

## 1. How real data reaches a template

```text
Crick-App backend ──(optional bridge)──┐
                                       ▼
Match Control UI ─┐          POST /api/live/:matchId           MatchState (one document per match)
Socket.IO ────────┼────────▶ POST /api/matches/:id/ball   ──▶  buildMatchView(match)  ──▶ view object
REST / curl ──────┘          PATCH /api/matches/:id             │
                                                               ▼
                                         graphic elements bind to view paths: {home.score}, {batter.name}, {event.title} …
                                                               │
                     graphics:command / POST /api/graphics/command / postMessage / window.CMS_OUTPUT
                                                               ▼
                          /output/<theme>?graphic=<key>&match=<id>  ──▶  OBS Browser Source (1920×1080, transparent)
```

- **Data** lives in a `MatchState` document. Every change is stored in PostgreSQL, broadcast as `match:update`, and every open output re-renders with the new values.
- **Cues** are separate from data: a command names a `graphic` key (`scoreboard`, `event-six`, `player-intro`, …) for a `themeId`; outputs switch to that graphic. Events (`event-four`, `event-six`, `event-wicket`, `event-milestone`) and replay transitions are also cueable this way.
- A template never reads `MatchState` directly — it reads the derived **`matchView`** (section 9). You set `MatchState` fields (section 6), and the view computes `{home.score}`, `{match.equation}`, `{batter.sr}`, `{featured.*}`, `{event.*}`, etc.

---

## 2. Conventions — ids, URLs, envelopes

| Thing | Value |
|---|---|
| Studio API (dev) | `http://localhost:8787` — the Vite UI on `:5173` proxies `/api` and `/socket.io`, so browser code can call relative paths |
| Output page | `http://localhost:5173/output/<themeId>?graphic=<key>&match=<matchId>` (also `/output/<themeId>/<key>` path form) |
| Auth | `STUDIO_AUTH=off` (current setup): **no auth header needed**. If Supabase accounts are turned on later: `Authorization: Bearer <access_token>` |
| REST envelope | success `{ "ok": true, "data": … }` · failure `{ "ok": false, "error": { "code", "message" } }` with HTTP 4xx/5xx |
| Content type | `Content-Type: application/json` on every POST/PATCH |

**Theme ids**

| Theme id | Name | Archetype |
|---|---|---|
| `theme-neon-strike` | Neon Strike | neon |
| `theme-royal-premier` | Royal Premier | royal |
| `theme-stadium-edge` | Stadium Edge | stadium |
| `theme-t20-arena` | T20 Arena | arena |

**Seeded match ids** — each starter match belongs to one theme (`defaultMatchForTheme` picks it automatically for that theme's outputs):

| Match id | Theme | Teams |
|---|---|---|
| `match-1` | `theme-neon-strike` | Nova Strikers vs Titan Rising |
| `match-2` | `theme-royal-premier` | Regal Monarchs vs Crown Sovereign |
| `match-3` | `theme-stadium-edge` | Blaze Union vs Iron Foundry |
| `match-4` | `theme-t20-arena` | Viper Collective vs Comet Syndicate |

New matches: `POST /api/matches` → id `match-<uuid>`.

**Graphic keys (22, identical for every theme)**

`scoreboard` · `compact-scoreboard` · `replay` · `replay-in` · `replay-overlay` · `replay-out` · `batting-summary` · `bowling-summary` · `player-intro` · `team-intro` · `team-compare` · `playing-xi` · `points-table` · `toss` · `match-result` · `match-info` · `event-four` · `event-six` · `event-wicket` · `event-milestone` · `innings-break` · `strategic-timeout`

Plus the pseudo-graphic **`__hide__`** — takes the output off air.

---

## 3. Studio REST commands

### 3.1 Data commands

| Method & path | Body | What it does |
|---|---|---|
| `GET /api/matches` | — | all matches |
| `GET /api/matches/:id` | — | one match |
| `POST /api/matches` | `{ "themeId": "theme-neon-strike" }` (optional) | creates a new match cloned from that theme's starter; returns the match (use its `id` from then on) |
| `PATCH /api/matches/:id` | any subset of top-level `MatchState` fields | **shallow merge** (`Object.assign`) — replaces whole top-level values (`players`, `innings`, `teams`, …). Persists + broadcasts `match:update`. Does **not** cue a graphic |
| `POST /api/matches/:id/state` | `{ "match": MatchState, "graphic"?: key, "event"?: MatchEvent }` | replaces the whole match, broadcasts, and cues `graphic` if present |
| `POST /api/matches/:id/ball` | `{ "outcome": "0" \| "1" \| "2" \| "3" \| "4" \| "6" \| "W" \| "WD" \| "NB" }` | applies one delivery (see 3.3), persists + broadcasts; auto-cues `event-four` / `event-six` / `event-wicket` / `event-milestone` when applicable. Returns `{ match, trigger?, event?, runs, label }` |
| `POST /api/live/:matchId` | `{ "match"?: MatchState, "graphic"?: key, "event"?: MatchEvent }` | external score adapter: replaces the match if given, broadcasts, then cues `graphic` if given (uses the match's own `themeId`). Match must already exist |

### 3.2 Cue commands

| Method & path | Body |
|---|---|
| `POST /api/graphics/command` | `{ "themeId": "theme-neon-strike", "graphic": "event-six", "matchId"?: "match-1", "event"?: {…}, "scene"?: "lower-third", "nonce"?: 123, "source"?: "api" }` → `{ "sent": true }` |

- `themeId` and `graphic` are required; `graphic` is a graphic key or `__hide__`.
- `matchId` is optional (it is included in the emitted envelope; outputs listen by theme).
- `scene`: when given, the cue is emitted **only** to outputs opened with `?scene=<same value>`. Without it, every output joined to `theme:<themeId>` receives the cue.
- `event`: optional override object for this cue (see 6.6) — merged over the match's own `event` while that graphic is showing. Cleared by the next cue that has no `event`.

### 3.3 `POST /api/matches/:id/ball` — what each outcome does

The ball is applied to the **current innings** (`match.innings[match.currentInnings - 1]`). Striker = first batter with `onStrike: true` (else `batters[0]`); bowler = `innings.bowler`.

| `outcome` | Runs added | Legal ball? | Other effects | Auto cue |
|---|---|---|---|---|
| `"0"` | 0 | yes | dot ball for bowler | — |
| `"1"` `"2"` `"3"` | 1 / 2 / 3 | yes | odd runs swap `onStrike` on all batters | — |
| `"4"` | 4 | yes | striker `fours +1` | `event-four` |
| `"6"` | 6 | yes | striker `sixes +1` | `event-six` |
| `"W"` | 0 | yes | `wickets +1` (max 10), bowler `wickets +1` | `event-wicket` |
| `"WD"` | 1 | **no** | wicket/balls unchanged | — |
| `"NB"` | 1 | **no** | wicket/balls unchanged | — |
| anything else | 0 | yes | label is echoed back | — |

Then for every outcome: `runs` and `partnershipRuns` increase on the innings, striker `runs += runs`, bowler `runs += runs` (so `WD`/`NB` credit 1 run to both striker and bowler — this is the studio's simplified local scorer), `recentBalls = [outcome, ...recentBalls].slice(0, 8)`, `lastEvent` + `recentEvents` are updated, `updatedAt` is set.

Generated event text:

| outcome | `type` | `title` | `kicker` | `subtitle` |
|---|---|---|---|---|
| 4 | `FOUR` | `FOUR` | `BOUNDARY · 4 RUNS` | `Cracked through the gap` |
| 6 | `SIX` | `SIX` | `MAXIMUM · 6 RUNS` | `Launched over long-on` |
| W | `WICKET` | `WICKET` | `BREAKTHROUGH` | `Timber. The crowd erupts.` |
| WD | `WIDE` | `WIDE` | `EXTRA · 1 RUN` | `Down the leg side` |
| NB | `NO BALL` | `NO BALL` | `EXTRA · FREE HIT NEXT` | `Overstepped` |
| 0 / 1 / 2 / 3 | `BALL` | `0 RUNS` / `1 RUN` / `2 RUNS` / `3 RUNS` | `LIVE CRICKET` | `Worked into the gap` |

`event.player` = striker name, `event.detail` = `<BATTING SHORT> · <runs>/<wickets> (<overs>)`, `event.at` = ISO timestamp.

**Milestone:** auto-triggered only when the striker crosses **50** on this ball (`runs >= 50` after and `< 50` before). Title becomes `FIFTY`, `CENTURY` (≥100) or `DOUBLE CENTURY` (≥200), kicker `HALF CENTURY` / `CENTURY` / `DOUBLE CENTURY`. Crossing 100 directly does not auto-trigger — cue `event-milestone` manually.

**Innings completion** — only when top-level `match.target` is set:
- `runs >= target` → `status: "complete"`, `winnerId` = batting team, `result: "<Team> won by <10 − wickets> wickets"`.
- else if `120 − balls <= 0` or `wickets >= 10` → other team wins by `max(1, target − runs − 1)` runs.
- else `statusText` becomes `<BATTING SHORT> need <target − runs> from <120 − balls>`.
- Without `match.target`, `statusText` becomes `<BATTING SHORT> <runs>/<wickets> (<overs>)`.

> Note: the studio's local scorer uses 120 balls for the countdown regardless of `format`. The narrow integer outcomes above mean "add a ball" (runs 1–3, 4, 6) work cleanly; "add 5 runs with a bye", "over throws", "retire hurt", accurate extras and undo are **not** modelled by `/ball`. For that use the full-state path (`POST /api/matches/:id/state` / `POST /api/live/:matchId`) or feed from the Crick-App backend (section 13), whose scoring engine handles all of it.

**Not done automatically by `/ball`:** bringing in a new batter after a wicket, changing the bowler after an over, ending an innings when the first innings reaches 20 overs without a target, or undoing a ball. See recipes in section 7.

---

## 4. Studio Socket.IO commands

Connect to `http://localhost:8787` (or same origin behind the Vite proxy) with `socket.io-client`.

### Client → server

| Event | Payload | Result |
|---|---|---|
| `output:join` | `{ themeId, matchId?, scene? }` | joins rooms `theme:<id>`, `match:<id>`, `scene:<scene>`; ack `output:ready { themeId, matchId, scene, clients }` |
| `studio:join` | `{ themeId }` | joins `theme:<id>` (editor presence) |
| `match:push` | `{ match: MatchState }` | replaces that match (if it exists), broadcasts `match:update`, ack `match:ack { id, updatedAt }` |
| `score:ball` | `{ matchId, outcome }` | same effect as `POST /api/matches/:id/ball`, broadcasts `match:update`; the trigger cue is emitted ~60 ms later |
| `graphics:command` | `{ themeId, matchId?, graphic, event?, nonce?, scene? }` | cue (same as `POST /api/graphics/command`), `source` is set to `"control"` |

### Server → client

| Event | Payload |
|---|---|
| `connected` | `{ id, time }` on connect |
| `output:ready` | `{ themeId, matchId, scene, clients }` |
| `graphics:command` | `{ themeId, matchId, graphic, event?, scene?, nonce, source }` |
| `match:update` | full `MatchState` — sent to rooms `match:<id>` and `theme:<themeId>` on every ball, PATCH, state or live call |
| `theme:update` | `{ id, updatedAt }` compact — output refetches the theme document |
| `match:ack` / `match:error` | reply to `match:push` |

---

## 5. Output page — URL, postMessage, replay cues

### URL

```text
/output/theme-neon-strike?graphic=scoreboard&match=match-1
/output/theme-royal-premier/player-intro            (path form)
```

| Param | Effect |
|---|---|
| `graphic` (or path key) | initial graphic, default `scoreboard` |
| `match` | which match to render; default = the match whose `themeId` is this theme (match-1 for Neon Strike, …) |
| `scene` | isolates this output to cues carrying the same `scene` |
| `t` | freeze at time `t` seconds (still frame) |
| `debug=1` | debug strip (theme, graphic, match, connection, replay stage) |
| `backdrop=1` | paint the studio backdrop instead of transparency (local preview only) |

For OBS: Browser Source 1920×1080, background transparent, URL as above. The page auto-joins `theme:<id>` + `match:<id>` (+ `scene`) over Socket.IO, so cues and `match:update` arrive live.

### postMessage (from a parent page / wrapper to the output iframe)

```js
iframe.contentWindow.postMessage({ type: 'cms:show', graphic: 'event-six', event: { title: 'SIX', player: 'Arjun Rehan' } }, '*');
iframe.contentWindow.postMessage({ type: 'cms:hide' }, '*');
iframe.contentWindow.postMessage({ type: 'cms:replay', event: { player: 'Arjun Rehan', title: 'FOUR' } }, '*');  // starts Replay IN
iframe.contentWindow.postMessage({ type: 'cms:replay-overlay' }, '*');   // optional manual jump to overlay
iframe.contentWindow.postMessage({ type: 'cms:replay-end' }, '*');       // plays Replay OUT, then restores live
```

### Messages the output sends to its parent (and as `cms:broadcast` DOM events)

`cms:replay-in { themeId }` · `cms:replay-switch { themeId, graphic: 'replay-in', at: 1.4 }` · `cms:replay-active { themeId }` · `cms:replay-out { themeId }` · `cms:live-switch { themeId, graphic: 'replay-out', at: 0.8 }` · `cms:live { themeId }`

The `*-switch` cues fire at the graphic's `coverage.switchAt` — the exact frame the transition fully covers the screen, i.e. where OBS/your video mixer should cut between live and replay. Timings (editable per graphic as `coverage { start, end, switchAt, source }`):

| Graphic | Duration | Behaviour | Coverage window | Cut (`switchAt`) | Cut to |
|---|---|---|---|---|---|
| `replay-in` | 3.2 s | one-shot | 0.95 – 2.45 s | 1.40 s | replay |
| `replay-overlay` | 6 s (holds as persistent lower third) | persistent | — | — | — |
| `replay-out` | 2.6 s | one-shot | 0.30 – 1.55 s | 0.80 s | live |

**Auto flow:** cue `replay-in` → at 3.2 s completion the output switches to `replay-overlay` automatically (showing the `event` passed with the cue, or the match's `lastEvent`) → stays until you cue `replay-out` → at 2.6 s completion it restores the previous graphic if it was a persistent one (scoreboard, compact scoreboard, batting/bowling summary), otherwise `scoreboard`.

### Same-window controller (OBS Custom Dock / console)

```js
window.CMS_OUTPUT.show('event-six');   // show a graphic
window.CMS_OUTPUT.hide();               // off air
window.CMS_OUTPUT.replay();             // Replay IN
window.CMS_OUTPUT.overlay();            // Replay overlay
window.CMS_OUTPUT.out();                // Replay OUT
window.CMS_OUTPUT.restore();            // back to live
```

**Auto-hide:** one-shot graphics (everything except `scoreboard`, `compact-scoreboard`, `batting-summary`, `bowling-summary`, `replay-overlay`) switch the output off when their animation completes. Persistent ones stay on air until another cue or `__hide__`.

---

## 6. MatchState — the data you send

```ts
interface MatchState {
  id: string;                 // match id (preserved by the API)
  themeId: string;            // theme whose graphics this match drives (output default pairing)
  tournament: string;         // "Global T20 Series"
  format: string;             // "T20 · 20 overs"  (drives projected-score overs limit: /odi|50/ → 50, /t10/ → 10, else 20)
  venue: string;
  city: string;
  date: string;               // ISO date
  status: 'upcoming' | 'live' | 'break' | 'complete';
  statusText: string;         // shown as {match.status}
  teams: [Team, Team];        // [home, away]
  players: Player[];          // both squads in one array
  innings: InningsState[];    // [first innings, second innings, ...]
  currentInnings: number;     // 1-based index into innings
  tossWinnerId?: string;
  tossDecision?: 'bat' | 'bowl';
  target?: number;            // chase target (top-level) — enables equation/completion logic
  result?: string;            // "Nova Strikers won by 6 wickets"
  winnerId?: string;          // team id — drives {winner.*} and match-result
  powerplay?: string;         // "52/1"
  featuredPlayerId?: string;  // player id — drives every {featured.*} template (player-intro)
  pointsTable: PointsRow[];   // drives {points.*} and {homeStats.*}/{awayStats.*}
  recentEvents: MatchEvent[]; // newest first
  lastEvent?: MatchEvent;     // drives {event.*}
  officials?: { umpires: string[]; referee: string; thirdUmpire: string };
  pitchReport?: string;       // {match.pitch}
  scheduleNote?: string;      // {match.schedule}
  updatedAt: string;
}
```

### 6.1 Team

```json
{ "id": "nova", "name": "Nova Strikers", "shortName": "NOVA", "color": "#00e0ff", "color2": "#0455a8", "logo": "data:image/svg+xml,…" }
```

`logo` is any image src (data URL or https URL) used by `{home.logo}` / `{away.logo}` / `{batting.logo}` / `{winner.logo}`; empty → image element renders blank. `color` / `color2` are CSS colours (hex or rgb). `teams[0]` is **home**, `teams[1]` is **away**.

### 6.2 Player

```json
{
  "id": "nova-p1", "name": "Arjun Rehan", "shortName": "A Rehan", "teamId": "nova",
  "role": "Batter", "country": "Domestic", "battingStyle": "Right hand", "bowlingStyle": "Right-arm offbreak",
  "portrait": "data:image/svg+xml,…", "jersey": 7,
  "stats": { "matches": 34, "runs": 720, "average": 18.42, "strikeRate": 104.3, "wickets": 0, "economy": 6.4, "best": "3/18", "fifties": 3, "hundreds": 0 },
  "form": [0, 17, 34, 51, 8]
}
```

`role` is shown verbatim in `{batter.role}`, `{bowler.role}`, `{featured.role}`, XI lists. `stats.*` drive `{featured.matches/runs/average/sr/wickets/economy/best/fifties/hundreds}`. `portrait` drives `{batter.portrait}`, `{bowler.portrait}`, `{featured.portrait}` (blank if empty).

### 6.3 InningsState, BatterState, BowlerState

```json
{
  "number": 2, "battingTeamId": "titans", "bowlingTeamId": "nova",
  "runs": 175, "wickets": 5, "balls": 110, "target": 185,
  "batters": [
    { "playerId": "titans-p2", "runs": 38, "balls": 26, "fours": 3, "sixes": 1, "onStrike": true },
    { "playerId": "titans-p1", "runs": 71, "balls": 42, "fours": 7, "sixes": 4, "onStrike": false }
  ],
  "bowler": { "playerId": "nova-p9", "overs": "3.5", "maidens": 0, "runs": 31, "wickets": 3, "dots": 7 },
  "extras": 6, "partnershipRuns": 24, "partnershipBalls": 17,
  "recentBalls": ["1", "4", "0", "6", "1", "W"]
}
```

- `batters` — only the batters currently at the crease (striker first with `onStrike: true`). The first `onStrike: true` entry is the **striker** (`{batter.*}`); the first `onStrike: false` entry is the **non-striker** (`{nonStriker.*}`); `rowBatters` lists both in array order.
- `recentBalls` — newest first, up to 8. Values `"0"–"6"`, `"W"`, `"WD"`, `"NB"`, or chip labels like `"1wd"`, `"2nb"`, `"1b"`, `"1lb"`, `"•"` — the `this-over` chips element understands all of them (see 11).
- `bowler.overs` is an overs string `"3.5"`; `economy` is computed from `runs` and `overs`.
- Only the current innings (`match.innings[currentInnings - 1]`) drives `batting.*`, `batter.*`, `bowler.*`, `partnership.*`, `recentBalls`, `score.*`. `home.*` / `away.*` use the innings whose `battingTeamId` equals that team's id (so each team's card shows its own innings even before/after the chase).

### 6.4 PointsRow

```json
{ "position": 1, "teamId": "nova", "teamName": "Nova Strikers", "teamShort": "NOVA", "teamColor": "#00e0ff",
  "played": 10, "won": 8, "lost": 2, "noResult": 0, "points": 16, "nrr": "+1.482", "qualified": true }
```

`teamName`/`teamShort`/`teamColor` fall back to the team record when omitted. `qualified: true` renders `"Q"` in `{points.n.qualified}`, otherwise `"—"`.

### 6.5 MatchEvent

```json
{ "type": "SIX", "title": "SIX", "subtitle": "Launched over long-on", "player": "Arjun Rehan",
  "detail": "NOVA · 184/4 (18.2)", "kicker": "MAXIMUM · 6 RUNS", "at": "2026-12-30T18:30:00.000Z" }
```

Every field is free text — this is how you put **any** player name, any wording, on an event graphic.

### 6.6 Event override on a cue

Any cue command can carry an `event` object. It is merged over the match's own `event` (`{...base.event, ...override, type: override.type || base.event.type}`) for as long as that graphic is showing, then cleared by the next cue without an event. Only the supplied keys override — omit `type` and the base `event.type` stays (so on `event-six` the badge still says `SIX` if you only pass `{ player, title, subtitle, detail, kicker }`).

---

## 7. Recipes — add balls, change player names, and every other real thing

All examples use `http://localhost:8787`. In PowerShell use `Invoke-RestMethod`; in JS use `fetch`; `curl` works too.

### 7.1 Rename a team / change colours / crest

`PATCH` shallow-merges top-level fields, so send the **whole `teams` array**:

```bash
curl -X PATCH http://localhost:8787/api/matches/match-1 -H "Content-Type: application/json" -d '{
  "teams": [
    { "id": "nova", "name": "Mumbai Warriors", "shortName": "MUM", "color": "#1e88e5", "color2": "#0d47a1", "logo": "https://…/mum.png" },
    { "id": "titans", "name": "Delhi Dynamos", "shortName": "DEL", "color": "#fb8c00", "color2": "#bf360c", "logo": "https://…/del.png" }
  ]
}'
```

Keep the same `id`s so innings/batters/players still reference the right team. Changing `teams[0].color` recolours every layer that uses `{home.color}` / `{batting.color}` tokens.

### 7.2 Change a player's name / role / jersey / stats / portrait

`players` is a top-level array → send the full array (read it first with `GET /api/matches/match-1`). All templates reading `batter.*`, `bowler.*`, `nonStriker.*`, `featured.*`, `homeXI.*`, `awayXI.*` update at once.

```bash
# read → edit in JS → PATCH
const m = (await (await fetch('http://localhost:8787/api/matches/match-1')).json()).data;
const p = m.players.find(x => x.id === 'titans-p2');
Object.assign(p, { name: 'Rohit Sharma', shortName: 'R Sharma', role: 'Batter', jersey: 45,
  stats: { ...p.stats, matches: 250, runs: 6800, average: 31.2, strikeRate: 142.5, fifties: 42, hundreds: 2 },
  portrait: 'https://…/rohit.png' });
await fetch('http://localhost:8787/api/matches/match-1', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ players: m.players }) });
```

- The striker's name in `{batter.name}` comes from `innings[current].batters[].playerId` → `players[].name`. To make a **different player** the striker, add/select that `playerId` in `innings[current].batters` and set `onStrike`.
- `event.player` is stored text on the event — change it in the event override (7.6) or edit `lastEvent.player`/`recentEvents[].player`.

### 7.3 Set the striker / non-striker / current bowler

Send the whole `innings` array (deep edits inside `innings` need the full array):

```js
const inn = m.innings[m.currentInnings - 1];
inn.batters = [
  { playerId: 'titans-p3', runs: 12, balls: 9, fours: 1, sixes: 0, onStrike: true },   // striker  → {batter.*}
  { playerId: 'titans-p4', runs: 5,  balls: 7, fours: 0, sixes: 0, onStrike: false },  // non-striker → {nonStriker.*}
];
inn.bowler = { playerId: 'nova-p10', overs: '0.0', maidens: 0, runs: 0, wickets: 0, dots: 0 };
await patch({ innings: m.innings });
```

`{batter.sr}` is computed (`runs / balls * 100`), `{bowler.economy}` is computed from `runs` and `overs`.

### 7.4 Add a ball (one call)

```bash
curl -X POST http://localhost:8787/api/matches/match-1/ball -H "Content-Type: application/json" -d '{ "outcome": "4" }'
```

Response `data`:

```json
{ "match": { …new MatchState… }, "trigger": "event-four",
  "event": { "type": "FOUR", "title": "FOUR", "subtitle": "Cracked through the gap", "player": "O'Connor Pike",
             "detail": "TITANS · 179/5 (18.3)", "kicker": "BOUNDARY · 4 RUNS", "at": "…" },
  "runs": 4, "label": "FOUR" }
```

The output on `theme-neon-strike` receives `match:update` (all score elements change) and, because `trigger` is set, the `graphics:command` cue for `event-four` with that event → the FOUR graphic slams on, plays once and hides itself. Same for `"6"`, `"W"`, and 50 for `event-milestone`.

Over Socket.IO: `socket.emit('score:ball', { matchId: 'match-1', outcome: '4' })`.

**Add a ball for a specific batter/bowler:** set `onStrike` / `bowler` first (7.3). `/ball` has no batter/bowler arguments.

**Undo the last ball:** there is no undo endpoint — capture the match before the ball (or keep a history in your controller) and restore it:

```js
// before: const before = await getMatch();   // GET /api/matches/match-1
await fetch('http://localhost:8787/api/matches/match-1/state', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ match: before }),      // broadcast match:update with the old score
});
```

### 7.5 Set the score directly (any state the local scorer can't express)

Read the match, edit it, `POST /api/matches/:id/state` with the full match (or `POST /api/live/:matchId`):

```js
m.innings[m.currentInnings - 1] = {
  ...m.innings[m.currentInnings - 1],
  runs: 186, wickets: 4, balls: 112,
  batters: [
    { playerId: 'titans-p2', runs: 54, balls: 31, fours: 5, sixes: 2, onStrike: true },
    { playerId: 'titans-p1', runs: 71, balls: 42, fours: 7, sixes: 4, onStrike: false },
  ],
  bowler: { playerId: 'nova-p9', overs: '4.0', maidens: 0, runs: 38, wickets: 2, dots: 9 },
  partnershipRuns: 60, partnershipBalls: 34,
  recentBalls: ['6', '1', '4', '0', '2', 'W', '1', '4'],
};
m.target = 185; m.innings[0].runs = 184; m.innings[0].wickets = 4; m.innings[0].balls = 120;
m.statusText = 'TITANS need 0 from 8'; m.status = 'complete';
m.winnerId = 'titans'; m.result = 'Titan Rising won by 6 wickets';
await fetch('http://localhost:8787/api/matches/match-1/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ match: m }) });
```

Every bound token derives from this: `{home.score}` = `184/4`, `{away.score}` = `186/4`, `{match.required}` = `0`, `{match.ballsRemaining}` = `8`, `{match.rr}` = `9.96`, `{batters…}`, `{batting.score}` = `186/4`, etc.

### 7.6 Show an event graphic with custom text (any player name, any language)

```bash
curl -X POST http://localhost:8787/api/graphics/command -H "Content-Type: application/json" -d '{
  "themeId": "theme-neon-strike", "matchId": "match-1", "graphic": "event-six",
  "event": { "title": "SIX", "kicker": "MAXIMUM · 6 RUNS", "subtitle": "Launched over long-on",
             "player": "Rohit Sharma", "detail": "MUM · 186/4 (18.4)", "type": "SIX" }
}'
```

Same for `event-four`, `event-wicket`, `event-milestone` (e.g. `{ "title": "CENTURY", "kicker": "CENTURY", "subtitle": "A captain's knock", "player": "Rohit Sharma", "detail": "100 runs from 58 balls" }`) and also `innings-break`, `strategic-timeout`, `match-result`, `player-intro` (these carry an `event` if you want an event-specific override, but they mostly read match data).

To change the event text on the **whole match** (so `replay-overlay` / `replay` show it too without an override), edit `lastEvent` + prepend to `recentEvents` and PATCH both arrays.

### 7.7 Player introduction — every field

`player-intro` reads `{featured.*}`. `featured` = `players.find(p => p.id === match.featuredPlayerId)`, falling back to the striker.

```js
await patch({ featuredPlayerId: 'titans-p2' });   // then edit that player's fields as in 7.2
```

| Template shows | Needs |
|---|---|
| name, jersey, role, team/teamName, portrait, country, battingStyle | the player record (`name`, `jersey`, `role`, `country`, `battingStyle`, `portrait`, `teamId`) and team name/short |
| matches, runs, average, sr, wickets, economy, best, fifties, hundreds | `player.stats.{matches, runs, average, strikeRate, wickets, economy, best, fifties, hundreds}` |

Then cue `player-intro`.

### 7.8 Team introduction / comparison / Toss / Match info

- **team-intro** — `{home.*}` / `{away.*}` (names, logos, score, overs), `{match.tournament}`, `{match.toss}`, `{match.venue}`. Set `tossWinnerId` + `tossDecision` for the toss line.
- **team-compare** — `{homeStats.*}` / `{awayStats.*}` come from the rows in `pointsTable` matching each team id. `FORM` row is static text in the template.
- **toss** — `{match.venue}`, `{match.format}`, `{home.short/logo}`, `{away.short/logo}`, `{match.toss}`.
- **match-info** — `match.tournament`, `venue`, `city`, `format`, `scheduleNote`, `officials.umpires[0..1]`, `officials.thirdUmpire`, `officials.referee`, `pitchReport`. (`MATCH NUMBER 24` and `18:30 LOCAL` are static text.)

### 7.9 Points table & team comparison data

`pointsTable` entries (6.4) drive both. The points-table template renders **5 rows** at fixed positions `01`–`05` (the position numbers are static; rows come from `points.0` … `points.4`). Pad with rows if you have fewer teams, or send up to 5.

### 7.10 Match result

```js
await patch({ status: 'complete', statusText: 'Titan Rising won', winnerId: 'titans', result: 'Titan Rising won by 6 wickets' });
await cue('match-result');
```

`{winner.name}` / `{winner.logo}` = team with id `winnerId` (falls back to `teams[1]`), `{match.result}` = `result`, `{home.score}` / `{away.score}` from the two innings.

### 7.11 Undo / correction / scoreboard off

- Restore state (7.4) then `POST /api/graphics/command { themeId, graphic: "__hide__" }` or cue the persistent graphic you want back (`scoreboard`).
- `__hide__` works from REST, Socket.IO, and `cms:hide`.

### 7.12 Cue reference — show any template

Universal cue (REST, works for every key):

```bash
curl -X POST http://localhost:8787/api/graphics/command \
  -H "Content-Type: application/json" \
  -d '{ "themeId": "theme-neon-strike", "matchId": "match-1", "graphic": "player-intro" }'
```

| Goal | `graphic` | Extra payload |
|---|---|---|
| Main scoreboard (persistent) | `scoreboard` | — |
| Compact top-left scoreboard (persistent) | `compact-scoreboard` | — |
| Batting summary (persistent) | `batting-summary` | — |
| Bowling summary (persistent) | `bowling-summary` | — |
| Player intro | `player-intro` | set `featuredPlayerId` first |
| Team intro | `team-intro` | — |
| Team comparison | `team-compare` | needs `pointsTable` |
| Playing XI | `playing-xi` | needs `players` (11 per team) |
| Points table | `points-table` | needs `pointsTable` (5 rows) |
| Toss | `toss` | — |
| Match result | `match-result` | set `winnerId`, `result` |
| Match info | `match-info` | `officials`, `pitchReport`, `scheduleNote` |
| FOUR / SIX / WICKET / Milestone | `event-four` / `event-six` / `event-wicket` / `event-milestone` | optional `event` override |
| Innings break | `innings-break` | — |
| Strategic timeout | `strategic-timeout` | — |
| Replay card (legacy) | `replay` | uses `lastEvent` |
| Replay IN → overlay → OUT | `replay-in`, `replay-overlay`, `replay-out` | `event` override shown on the overlay |
| Take output off air | `__hide__` | — |

---

## 8. Binding language

In the Design Studio, any text layer can contain literal text plus `{tokens}`; an element's `bind` field (Inspector → Data) points to a single path and **replaces the whole text** when it resolves to a non-object value.

| Syntax | Where | Behaviour |
|---|---|---|
| `{home.score}` | any text layer | replaced with `String(value)`; missing / null / object → empty string |
| `bind: "event.title"` | element property | resolver result wins over `{tokens}`; non-object values only |
| `showIf: "batter.onStrike"` | element property | layer is hidden unless the path is truthy (hidden only in preview/output; still visible while editing) |
| `{home.logo}` in `src` | image element | image source from the data |
| `{home.color}` in a fill / stroke | colour tokens | live colour from data |
| `prefix {token} suffix` | text | mixed literal + tokens (`'OVERS {home.overs}  ·  RR {home.rr}'`) |

Path rules (`resolveBind`): split on `.`; arrays use numeric index (`points.0.team`, `homeXI.4.name`, `match.officials.umpires.0`); object keys are checked exactly then lower-cased. Token regex: `/\{([a-zA-Z0-9_.]+)\}/g`.

Arrays you can index: `homeXI`, `awayXI`, `battingXI`, `bowlingXI` (0-based; each item is a full Player + `index` 1-based), `points` (0-based), `rowBatters` (0 = first in innings order, 1 = second), `recentBalls`/`thisOver`.

---

## 9. matchView path reference (every token)

Everything `buildMatchView(match)` produces. `—` = placeholder used when missing.

### `home` and `away` (team row + that team's innings)

| Path | Meaning |
|---|---|
| `home.name` / `away.name` | full team name |
| `home.short` / `away.short` | short name (e.g. `NOVA`) |
| `home.abbr` / `away.abbr` | first 3 letters of short name |
| `home.color` / `home.color2` | team colours (CSS colour string) |
| `home.logo` / `away.logo` | crest image src (empty if none) |
| `home.runs` / `home.wickets` | that team's innings runs / wickets (`0` before it bats) |
| `home.overs` / `away.overs` | overs string (`"18.2"`, or `"0.0"` before batting) |
| `home.score` / `away.score` | `"184/4"` (or `"—"` before batting) |
| `home.rr` / `away.rr` | run rate `"9.20"` (`"0.00"` before batting) |

### `batting` and `bowling` (current innings teams)

| Path | Meaning |
|---|---|
| `batting.name/short/abbr/color/color2/logo` | batting team |
| `batting.runs/wickets/overs/score/rr` | current innings score, overs, run rate |
| `bowling.name/short/abbr/color/color2/logo` | bowling team |
| `bowling.runs/wickets/overs/score/rr` | always `0`, `0`, `"0.0"`, `"—"`, `"0.00"` (no innings attached) |

### `match`

| Path | Meaning / formula |
|---|---|
| `match.tournament`, `match.format`, `match.venue`, `match.city`, `match.date` | from MatchState |
| `match.status` | `statusText` |
| `match.result` | `result ?? ''` |
| `match.won` | `true` when `target` is set and `required === 0` |
| `match.completed` | `status === 'complete'` |
| `match.target` | `match.target ?? (currentInnings > 1 ? firstInnings.runs + 1 : '')` |
| `match.required` | `target ? max(0, target − current.runs) : ''` |
| `match.ballsRemaining` | `max(0, 120 − current.balls)` (always 120-ball innings) |
| `match.equation` | target set: `<BAT SHORT> won` if required = 0, else `<BAT SHORT> need <required> from <ballsRemaining> balls`; no target: `<FIRST TEAM SHORT> set the total` |
| `match.rr` | `current.runs / (current.balls / 6)` → 2 decimals (`"0.00"` with 0 balls) |
| `match.rrr` | `required / (ballsRemaining / 6)` → 2 decimals, else `"—"` |
| `match.projected` | `round(rr × oversLimit)`; `oversLimit` = 50 if `format` matches `/odi\|50/i`, 10 if `/t10/i`, else 20 |
| `match.innings` | current innings number (1 or 2) |
| `match.inningsLabel` | `"1st innings"` / `"2nd innings"` |
| `match.powerplay` | `powerplay ?? '—'` |
| `match.toss` | `"<TOSS WINNER SHORT> won the toss and chose to <bat\|bowl>"` or `''` |
| `match.winner` | winner team's full name or `''` |
| `match.officials` | `{ umpires: [...], referee, thirdUmpire }` (object; index with `match.officials.umpires.0`) |
| `match.pitch` | `pitchReport ?? ''` |
| `match.schedule` | `scheduleNote ?? ''` |

### `batter` (striker), `nonStriker`, `rowBatters`

| Path | Meaning |
|---|---|
| `batter.name` / `batter.short` | player name / short name (`—` if missing) |
| `batter.runs` / `batter.balls` / `batter.fours` / `batter.sixes` | batting figures |
| `batter.sr` | strike rate `runs / balls × 100` 1 decimal (`"0.0"`) |
| `batter.onStrike` | boolean |
| `batter.jersey` / `batter.portrait` / `batter.role` | from the player record |
| `nonStriker.*` | identical set for the non-striker |
| `rowBatters.0.*`, `rowBatters.1.*` | the two crease batters in `innings.batters` order (same fields) |

### `bowler`

`bowler.name`, `.short`, `.overs`, `.maidens`, `.runs`, `.wickets`, `.economy` (`runs / (oversInBalls/6)` 2 dp, `"0.00"` if 0 balls), `.dots`, `.role`, `.portrait`

### Batting extras

| Path | Meaning |
|---|---|
| `partnership.runs` / `partnership.balls` | current partnership |
| `recentBalls` | current innings `recentBalls` array (newest first) |
| `thisOver` | alias of `recentBalls` — read by the `this-over` chips element |

### `featured` (player intro)

`featured.name`, `.short`, `.role`, `.country`, `.team` (short), `.teamName`, `.teamColor`, `.portrait`, `.jersey`,
`.matches`, `.runs`, `.average`, `.sr` (from `stats.strikeRate`), `.wickets`, `.economy`, `.best`, `.fifties`, `.hundreds`

### Squads

`homeXI.0..n.*`, `awayXI.0..n.*`, `battingXI.0..n.*`, `bowlingXI.0..n.*` — each item is the full Player (`id`, `name`, `shortName`, `teamId`, `role`, `country`, `battingStyle`, `bowlingStyle`, `portrait`, `jersey`, `stats`, `form`) plus `index` (1-based). `homeXI` = players with `teamId === teams[0].id`, `awayXI` = `teams[1]`, `battingXI` / `bowlingXI` = current innings teams.

### `homeStats` / `awayStats`

From the `pointsTable` row whose `teamId` matches: `.points`, `.won`, `.lost`, `.nrr`, `.played` (defaults `0` / `"0.000"`).

### `winner`

`winner.name`, `.short`, `.abbr`, `.color`, `.color2`, `.logo`, `.runs`, `.wickets`, `.overs`, `.score`, `.rr` — for `winnerId`'s team (falls back to `teams[1]`) with its batting innings.

### `points` (array)

`points.0.*` … `points.n.*`:

| Key | Meaning |
|---|---|
| `.position` | league position (number) |
| `.team` | short name (e.g. `NOVA`) |
| `.fullName` | full team name |
| `.color` | team colour |
| `.played` / `.won` / `.lost` / `.noResult` | counts |
| `.points` | points |
| `.nrr` | net run rate text (e.g. `+1.482`) |
| `.qualified` | `"Q"` or `"—"` |

### `event`

From `lastEvent ?? recentEvents[0]` (with defaults if neither exists): `event.title` (default `FOUR`), `event.subtitle` (`Cracked through cover`), `event.player` (`featured.name` or `—`), `event.detail` (`''`), `event.kicker` (`''`), `event.type` (`FOUR`), `event.at` (`''`).

### `score`

`score.home` (`"184/4"`), `score.away` (`"175/5"`), `score.runs`, `score.wickets`, `score.overs`, `score.runRate`, `score.target`, `score.required`, `score.ballsRemaining`, `score.wicketsLeft` (`max(0, 10 − wickets)`).

---

## 10. Template-by-template reference (all 22 graphics)

Every key exists on every theme; `{…}` tokens below are the bindings actually present in the built-in template (`src/domain/graphics.ts`, `src/domain/replay.ts`). **Cue** is always:

```json
POST /api/graphics/command
{ "themeId": "theme-neon-strike", "matchId": "match-1", "graphic": "<key>" }
```

One-shot graphics hide themselves at the end of their duration; persistent ones stay until the next cue or `__hide__`.

### 10.1 `scoreboard` — Main scoreboard
**Group:** PERSISTENT · **Persistent** · 4.2 s animation (holds) · categories: Match graphics

- **Fields used:** `{home.short}`, `{home.score}`, `{home.overs}`, `{home.rr}`, `{home.logo}`, `{home.color}`, `{away.short}`, `{away.score}`, `{away.overs}`, `{away.rr}`, `{away.logo}`, `{away.color}`, `{match.inningsLabel}`, `{match.required}`, `{match.ballsRemaining}`, `{match.powerplay}`, `{partnership.runs}`, `{partnership.balls}`, `{match.target}`, `{match.rrr}`, `{match.format}`, `{match.equation}`.
- **Per archetype:** all four read the same main fields. Royal shows `{match.equation}` + `TARGET {match.target} · PARTNERSHIP … · REQ RATE {match.rrr}`. Stadium shows `{match.format}`, `{match.equation}`, `{match.required}`, `RUNS FROM {match.ballsRemaining} BALLS`, ticker with `{match.target}`, `{partnership.*}`, `{match.rrr}`, `{match.powerplay}`. Arena shows `NEED {match.required} FROM {match.ballsRemaining}`, `REQUIRED RATE {match.rrr} · TARGET {match.target}`, `{partnership.*}`, `{match.powerplay}`, `{match.inningsLabel}`. Neon additionally has BOTH team colour strips and a `CHASE` block. (Static kickers such as `GLOBAL T20 SERIES · MATCH 24 · LIVE` are editable text, not bound.)
- **Set:** both teams present in `teams` and `innings` (home/away scores), `target` for the chase block, `powerplay` text, `match.format`.
- **Cue:** `scoreboard` (also the default graphic on the output page).

### 10.2 `compact-scoreboard` — Compact scoreboard
**Group:** PERSISTENT · **Persistent** · 3.6 s

- **Fields:** `{home.logo}`, `{home.short}`, `{home.score}`, `{home.overs}`, `{away.logo}`, `{away.short}`, `{away.score}`, `{away.overs}`, `{match.equation}`, `{match.rrr}`.
- **Cue:** `compact-scoreboard`.

### 10.3 `replay` — Replay card (legacy)
Duration 4.2 s · one-shot · full-screen legacy card (kept for older packages; the 3-part replay set below is the current flow)

- **Fields:** `{event.player}`, `{event.subtitle}`, `{event.detail}`, `{match.tournament}`, `{batting.color}`, `{batting.logo}`, `{home.short}`, `{away.short}`, `{home.score}`, `{home.overs}`, `{away.score}`, `{away.overs}`, `{match.venue}`, `{match.format}`.
- **Cue:** `replay` (uses the match's `lastEvent`; pass `event` on the cue to override).

### 10.4 `replay-in` — Replay IN transition
**Group:** TRANSITION · one-shot · **3.2 s** · coverage 0.95–2.45 s · cut at **1.40 s** (`source: replay`)

- **Fields:** `{match.tournament}`, `{home.short}`, `{away.short}`, `{match.format}`. The `REPLAY` title, kicker labels and wipe graphics are fixed template text; an `event` passed on the cue is carried through to the overlay that follows.
- **Cue:** `replay-in` (or `cms:replay` postMessage). Completing it automatically shows `replay-overlay`. At `switchAt` the output emits `cms:replay-switch` so your mixer can cut to the replay footage.

### 10.5 `replay-overlay` — Replay overlay
**Group:** REPLAY · **Persistent** · 6 s default hold · transparent lower third

- **Fields:** `{event.title}`, `{event.player}`, `{event.subtitle}`, `{event.detail}`, `{match.tournament}`, `{batting.logo}`.
- **Cue:** `replay-overlay` (auto after `replay-in`, or direct) with optional `event`. Stays until `replay-out` / `cms:replay-end`.

### 10.6 `replay-out` — Replay OUT transition
**Group:** TRANSITION · one-shot · **2.6 s** · coverage 0.30–1.55 s · cut at **0.80 s** (`source: live`)

- **Fields:** static `BACK TO LIVE` styling; no data tokens.
- **Cue:** `replay-out` (or `cms:replay-end`). On completion restores the previous persistent graphic (else `scoreboard`) and emits `cms:live`; at `switchAt` emits `cms:live-switch`.

### 10.7 `batting-summary` — Batting summary
**Group:** MATCH_INFORMATION · **Persistent** · 4.0 s · lower panel

- **Fields:** `{batter.portrait}`, `{batter.name}`, `{batter.role}`, `{batter.runs}`, `{batter.balls}`, `{batter.fours}`, `{batter.sixes}`, `{batter.sr}`, `{batting.color}`, `{batting.name}`, `{match.inningsLabel}`, `{partnership.runs}`, `{partnership.balls}`, `{nonStriker.name}`, `{nonStriker.runs}`, `{nonStriker.balls}`. Labels are fixed: `ON STRIKE`, `RUNS`, `BALLS`, `FOURS`, `SIXES`, `STRIKE RATE`.
- **Set:** striker & non-striker in `innings[current].batters`, a `portrait` per player.
- **Cue:** `batting-summary`.

### 10.8 `bowling-summary` — Bowling summary
**Group:** MATCH_INFORMATION · **Persistent** · 4.0 s

- **Fields:** `{bowler.portrait}`, `{bowler.name}`, `{bowler.role}`, `{bowler.overs}`, `{bowler.maidens}`, `{bowler.runs}`, `{bowler.wickets}`, `{bowler.economy}`, `{bowler.dots}`, `{bowling.color}`, `{bowling.name}`, `{match.inningsLabel}`, `{match.format}`. Footnote: `SPELL {bowler.overs}-{bowler.maidens}-{bowler.runs}-{bowler.wickets} · ECONOMY {bowler.economy} · BEST 3/18` (the `3/18` is static).
- **Set:** `innings[current].bowler` + that player's record.
- **Cue:** `bowling-summary`.

### 10.9 `player-intro` — Player introduction
**Full screen** · one-shot · 4.6 s · differs by archetype (royal / stadium / arena / neon layouts)

- **Fields (all four):** `{featured.name}`, `{featured.jersey}`, `{featured.role}`, `{featured.team}` (short) / `{featured.teamName}`, `{featured.portrait}`, `{featured.matches}`, `{featured.runs}`, `{featured.average}`, `{featured.sr}`, `{featured.best}`, `{featured.fifties}`, `{featured.hundreds}`.
- **Archetype extras:** stadium adds `{featured.country}`, `{featured.battingStyle}`; arena adds `{featured.wickets}`; neon adds `{featured.country}` in the footer.
- **Set:** `featuredPlayerId` → player with `name`, `jersey`, `role`, `country`, `battingStyle`, `portrait`, `stats.*` (7.2 / 7.7).
- **Cue:** `player-intro`.

### 10.10 `team-intro` — Team introduction
**Full screen** · one-shot · 4.4 s

- **Fields:** `{home.logo}`, `{away.logo}`, `{home.name}`, `{away.name}`, `{home.short}`, `{home.score}`, `{home.overs}`, `{away.short}`, `{away.score}`, `{away.overs}`, `{match.tournament}`, `{match.toss}`, `{match.venue}`.
- **Cue:** `team-intro`.

### 10.11 `team-compare` — Team comparison
**Full screen** · one-shot · 4.2 s

- **Fields:** `{home.logo}`, `{away.logo}`, `{home.short}`, `{away.short}`, `{home.color}`, `{away.color}`, `{homeStats.points}`, `{homeStats.won}`, `{homeStats.nrr}`, `{awayStats.points}`, `{awayStats.won}`, `{awayStats.nrr}`, `{match.tournament}`. Rows: POINTS, WINS, NET RUN RATE, FORM (static `W W L W W` / `W L W W L`). Bar widths are proportional to the row index (decorative).
- **Set:** `pointsTable` rows for both teams.
- **Cue:** `team-compare`.

### 10.12 `playing-xi` — Playing XI
**Full screen** · one-shot · 4.6 s

- **Fields:** `{match.tournament}`, `{match.venue}`, `{home.logo}`, `{home.name}`, `{home.short}`, `{away.logo}`, `{away.name}`, `{away.short}`, `{homeXI.0.name}` (captain line), `{awayXI.0.name}`, `{homeXI.0..10.name}`, `{homeXI.0..10.role}`, `{awayXI.0..10.name}`, `{awayXI.0..10.role}`. Numbers 01–11 are static.
- **Set:** `players` with 11 per team; **index 0 is shown as captain** (`CAPTAIN {homeXI.0.name}`).
- **Cue:** `playing-xi`.

### 10.13 `points-table` — Points table
**Full screen** · one-shot · 4.8 s

- **Fields (5 rows):** per row `i = 0..4` → `{points.i.team}`, `{points.i.fullName}`, `{points.i.played}`, `{points.i.won}`, `{points.i.lost}`, `{points.i.noResult}`, `{points.i.points}`, `{points.i.nrr}`, `{points.i.qualified}`. Columns: TEAM, P, W, L, NR, PTS, NRR, Q. Position numbers `01`–`05` are static text. Header/legend static.
- **Cue:** `points-table`.

### 10.14 `toss` — Toss
**Full screen** · one-shot · 4.0 s

- **Fields:** `{home.logo}`, `{away.logo}`, `{home.short}`, `{away.short}`, `{match.venue}`, `{match.format}`, `{match.toss}`. `PITCH BATTING PARADISE` / `DEW FACTOR HIGH` / decision line are static.
- **Set:** `tossWinnerId`, `tossDecision` → `match.toss` = `"<SHORT> won the toss and chose to bat|bowl"`.
- **Cue:** `toss`.

### 10.15 `match-result` — Match result
**Full screen** · one-shot · 4.6 s

- **Fields:** `{winner.logo}`, `{winner.name}`, `{match.result}`, `{home.score}`, `{home.overs}`, `{away.score}`, `{away.overs}`, `{match.tournament}`.
- **Set:** `winnerId`, `result`, `status: 'complete'`.
- **Cue:** `match-result`.

### 10.16 `match-info` — Match information
**Full screen** · one-shot · 4.2 s

- **Fields:** `{match.schedule}`, `{match.venue}`, `{match.city}`, `{match.format}`, `{match.tournament}`, `{match.officials.umpires.0}`, `{match.officials.umpires.1}`, `{match.officials.thirdUmpire}`, `{match.officials.referee}`, `{match.pitch}`. `MATCH NUMBER 24`, `START 18:30 LOCAL` are static.
- **Cue:** `match-info`.

### 10.17–10.20 Event graphics — `event-four`, `event-six`, `event-wicket`, `event-milestone`
**Group:** EVENT · one-shot · 4.0 / 4.4 / 4.2 / 4.6 s · full screen with animated title

- **Fields (all four):** `{event.kicker}`, `{event.title}` (also `bind`), `{event.player}`, `{event.subtitle}`, `{event.detail}`, `{event.type}` (badge), `{match.venue}`, `{match.tournament}`, `{batting.logo}`. Static per key: ghost word (`FOUR`/`SIX`/`WICKET`/`MILESTONE`) and fallback kicker (`BOUNDARY · 4 RUNS`, `MAXIMUM · 6 RUNS`, `BREAKTHROUGH`, `MILESTONE UNLOCKED`).
- **Default text without override:** from the match's `event` (section 6.5). With an override, any of `title`, `subtitle`, `player`, `detail`, `kicker`, `type` can be set per cue.
- **Cue:** `event-four` / `event-six` / `event-wicket` / `event-milestone` — or automatically from `POST /api/matches/:id/ball` (`4`, `6`, `W`, 50-run milestone).

### 10.21 `innings-break` — Innings break
**Full screen** · one-shot · 4.0 s

- **Fields:** `{home.score}`, `{home.short}`, `{home.overs}`, `{away.score}`, `{away.short}`, `{away.overs}`, `{match.equation}`, `{match.target}`, `{match.rrr}`, `{match.tournament}`.
- **Cue:** `innings-break`.

### 10.22 `strategic-timeout` — Strategic timeout
**Full screen** · one-shot · 4.0 s

- **Fields:** `{match.tournament}`, `{match.equation}`, `{batting.score}`, `{batting.overs}`, `{batting.rr}`, `{match.rrr}`.
- **Cue:** `strategic-timeout`.

### Event library presets (Match Control → Event library)

These are just convenient `event` override values over the four event templates / break / result templates:

| Preset label | `graphic` | `event.kicker` | `event.subtitle` |
|---|---|---|---|
| FOUR | `event-four` | `BOUNDARY · 4 RUNS` | `Cracked through the gap` |
| SIX | `event-six` | `MAXIMUM · 6 RUNS` | `Launched over long-on` |
| WIDE / NO BALL | `event-four` | `EXTRA · 1 RUN` / `EXTRA · FREE HIT NEXT` | `Down the leg side` / `Overstepped` |
| FREE HIT | `event-six` | `FREE HIT · MAXIMUM` | `No field restriction` |
| WICKET / RUN OUT / BOWLED / CAUGHT / LBW / STUMPED / HAT-TRICK | `event-wicket` | `BREAKTHROUGH` / `RUN OUT` / `BOWLED` / `CAUGHT` / `LBW` / `STUMPED` / `HAT-TRICK` | `Timber. The crowd erupts.` / `Direct hit…` / `Through the gate.` / `Taken cleanly in the deep.` / `Trapped in front…` / `Lightning hands behind the stumps.` / `Three in three. Scenes.` |
| MAIDEN OVER / FIVE WICKET HAUL | `event-milestone` | `MAIDEN OVER` / `FIVE WICKET HAUL` | `Six dots. Pressure applied.` / `A spell to remember.` |
| FIFTY / CENTURY / DOUBLE CENTURY | `event-milestone` | `HALF CENTURY` / `CENTURY` / `DOUBLE CENTURY` | `Fifty up. The innings turns.` / `Three figures. A captain's knock.` / `An innings for the archives.` |
| INNINGS BREAK | `innings-break` | `INNINGS BREAK` | `The chase is set.` |
| STRATEGIC TIMEOUT / DRINKS BREAK | `strategic-timeout` | `STRATEGIC TIMEOUT` / `DRINKS BREAK` | `Teams return in 150 seconds.` / `A short pause in play.` |
| MATCH WON | `match-result` | `MATCH RESULT` | `The final whistle.` |
| PLAYER OF THE MATCH | `player-intro` | `PLAYER OF THE MATCH` | `The standout performance.` |

---

## 11. Reusable blocks & the live ticker

In the Design Studio's block library (add into any graphic or blank canvas):

| Block id | Name | What it is / bindings |
|---|---|---|
| `score-bug` | Score bug | `{home.logo}`, `{home.short}`, `{home.score}`, `{home.overs}`, `{away.logo}`, `{away.short}`, `{away.score}`, `{match.equation}` |
| `scorebar` | Scorebar (full-width 1920×150) | `{batting.color}`, `{batting.short}`, `{batting.score}`, `{batting.overs}`, `{batter.name}`, `{batter.runs}`, `{batter.balls}`, `{nonStriker.name}`, `{nonStriker.runs}`, `{nonStriker.balls}`, `{bowler.name}`, `{bowler.wickets}`, `{bowler.runs}`, `{match.rr}`, `{match.projected}`, plus a **This-over chips** element (`this-over`) |
| `ticker` | Live ticker (bottom bar 1920×56) | `LIVE · {match.tournament}` and `{home.short} {home.score} ({home.overs}) · {away.short} {away.score} ({away.overs}) · {match.equation}` |
| `stat-row` | Stat row | labels `POWERPLAY`, `PARTNERSHIP`, `TARGET`, `REQ RATE` → values `52/1` (static), `{partnership.runs}`, `{match.target}`, `{match.rrr}` |
| `team-badge` | Team badge | `{home.logo}`, `{home.short}`, `{home.score}`, `{home.overs}` |
| `points-row` | Points row | `{points.0.team}`, `{points.0.played}`, `{points.0.won}`, `{points.0.lost}`, `{points.0.noResult}`, `{points.0.points}`, `{points.0.nrr}` |
| `lower-third` | Lower third | static text layers (`MATCH UPDATE`, heading, body) — replace text or add tokens yourself |
| `event-burst` | Event burst | decorative ring + static `SIX` title |

### This-over chips (`this-over` element)

A live ball-by-ball row. It reads **`thisOver`** (same array as `recentBalls`, newest first) and shows the last `max` entries oldest→newest. Never shows anything in output when empty.

| `over` config | Default | Meaning |
|---|---|---|
| `max` | 6 | chips to show (1–10) |
| `size` | 18 | chip diameter px (10–56) |
| `gap` | 6 | px between chips |
| `align` | `left` | `left` / `center` / `right` |
| `showLabel` / `label` | `false` / `THIS OVER` | caption above chips |
| `boundaryColor` / `wicketColor` / `extraColor` | theme accent / `#c81d33` / `#e8a317` | chip fills |
| `chipColor` / `chipInk` | auto light/dark | normal chip fill / text |

Chip classification: `W` → wicket · `4` / `6` → boundary · `wd`, `nb`, `1wd`, `2nb`, `1b`, `1lb` → extra · `0`, `•`, `dot` → dot (small circle) · anything else → normal run number.

> **Fix shipped with this guide:** `buildMatchView` now exposes `thisOver` (alias of `recentBalls`), so the scorebar chips and any custom `this-over` element animate with the real balls from the match. Balls added through `/ball` or `recentBalls` you send appear immediately.

---

## 12. Crick-App (ActiScore) backend — data & every command

The Crick-App backend (`Crick-App/backend`, Express + direct PostgreSQL — same server and database as Studio, `win-13itdvn82hk.tail703dea.ts.net:5432/cricket_studio`, no Supabase — public host `https://ticker.acticossportsandevents.com`, local dev port `4000`) is the **source of real match data**: the Flutter app scores ball-by-ball and syncs it; the backend computes and stores everything below. Its own tables sit next to Studio's `studio_records` / `studio_events` in that database; Studio data is not modified.

### 12.1 Data pipeline

```text
Flutter app scoring ──▶ POST /api/match  (full snapshot {match, teams, players, innings, events, matchPlayers, scoring})
                             │
                             ▼
                  Postgres tables: matches · teams · players · innings · ball_events · match_players
                             │
                             ├─▶ SSE  GET /api/matches/:id/stream   event: hello / event: ball  (overlay payload)
                             └─▶ REST GET /api/live  ·  GET /api/live/:id  ·  GET /api/matches/:id

Scorer/admin (v1) ──▶ POST /api/v1/matches/:id/commands  {DELIVERY | UNDO | CORRECTION}
                             └─▶ commits event → rebuilds liveView → same SSE stream "ball"
```

### 12.2 Database fields (what is stored)

| Table | Key columns |
|---|---|
| `matches` | `id` (7-digit or UUID), `team_a_id`, `team_b_id`, `overs`, `venue`, `tournament`, `overlay_slug`, `overlay_name`, `status` (`setup`/`live`/`completed`/…), `result_text`, `toss_winner_id`, `toss_decision` (`bat`/`bowl`), `toss_winner_name`, `overs_per_bowler`, `power_play`, `created_by`, `created_at`, `updated_at`, `completed_at`, `revision` |
| `teams` | `id`, `name`, `short_name`, `color` (bigint, e.g. `0x0b6b3a`), `created_at` |
| `players` | `id`, `name`, `team_id`, `role` (`batter`/`bowler`/`allRounder`/`wicketKeeper` …), `created_at` |
| `innings` | `id` (`<matchId>_i1`, `_i2`), `match_id`, `number`, `batting_team_id`, `bowling_team_id`, `target` |
| `ball_events` | `id`, `innings_id`, `seq`, `batter_id` (striker), `non_striker_id`, `bowler_id`, `runs_bat`, `extra_runs`, `extra_type` (`none`/`wide`/`noBall`/`bye`/`legBye`/`penalty`), `is_wicket`, `wicket_type` (`bowled`/`caught`/`lbw`/`stumped`/`runOut`/`hitWicket`/`retiredHurt`/…), `dismissed_player_id`, `fielder_id`, `created_at` |
| `match_players` | `match_id`, `team_id`, `player_id`, `batting_order` |

### 12.3 Legacy app sync — `POST /api/match`

Auth: `Authorization: Bearer <app user token>` (match scorer/organiser) or `x-admin-key: <ADMIN_KEY>`.
Body (camelCase, as the Flutter app sends it):

```json
{
  "match": {
    "id": "9934080", "teamAId": "…", "teamBId": "…", "overs": 20,
    "venue": "Mumbai", "tournament": "Premier Cup", "status": "live",
    "resultText": "", "tossWinnerId": "…", "tossDecision": "bat",
    "overlaySlug": "", "overlayName": "", "createdAt": 1767220000000,
    "oversPerBowler": 4, "powerPlay": 6
  },
  "teams": [
    { "id": "…", "name": "Ucs 12", "shortName": "UCS", "color": 745266 },
    { "id": "…", "name": "Shon11", "shortName": "SHO", "color": 745266 }
  ],
  "players": [ { "id": "…", "name": "Dhoni", "teamId": "…", "role": "batter" } ],
  "innings": [ { "id": "9934080_i1", "number": 1, "battingTeamId": "…", "bowlingTeamId": "…", "target": null } ],
  "events": [
    { "id": "e_abc", "inningsId": "9934080_i1", "seq": 1, "batterId": "…", "nonStrikerId": "…", "bowlerId": "…",
      "runsBat": 4, "extraRuns": 0, "extraType": "none", "isWicket": false, "wicketType": null,
      "dismissedPlayerId": null, "fielderId": null }
  ],
  "matchPlayers": [ { "teamId": "…", "playerId": "…", "battingOrder": 1 } ],
  "scoring": { "deviceId": "phone-1", "epoch": 3, "sentAt": 1767220123456, "preview": false }
}
```

- First push creates teams/players/match/innings; later pushes write the ball delta (events upsert + missing ones deleted → **undo works by sending the snapshot without the last ball**).
- `scoring.preview: true` → live view broadcast immediately without writing to DB (used while the previous save is still in flight).
- `scoring.sentAt` guards against out-of-order late saves.

### 12.4 Read commands

| Method & path | Returns |
|---|---|
| `GET /api/live` | array of live views (all `status = 'live'` matches, most recently updated first). Short shared cache |
| `GET /api/live/:id` | one live view (409 if the match has no innings) |
| `GET /api/matches/:id/stream` | **SSE**: first `event: hello` with the live view, then `event: ball` with a fresh live view on every delivery; `: ping` every 20 s. Also control events `graphic-control`, `team-intro`, `team-intro-hide` |
| `GET /api/matches/:id` | `{ match, innings: [{…innings, events, score, battingTeam, bowlingTeam}] }` |
| `GET /api/matches` | live views for every match (fallback shape `{matchId,status,venue,overs,tournament,teamA,teamB}` for matches without innings) |
| `GET /api/match-options` | lightweight picker list |
| `GET /api/state` | bulk dump: `{teams, players, matches, innings, events, matchPlayers}` (source of every player name/id) |
| `GET /api/teams` | teams with their players `{id,name,role}` |
| `GET /api/tickers?matchId=` | ticker lines + live views |
| `GET /api/health` / `/api/ping` | service up |

**Live view (overlay payload) fields** — from `liveView()` in `routes.js` + `overlaystats.js` + `extraMatchData()`:

| Field | Shape / meaning |
|---|---|
| `matchId`, `status`, `overs`, `venue`, `overlaySlug`, `overlayName` | match basics |
| `teamA`, `teamB` | `{id, name, shortName, color, createdAt}` |
| `battingTeamId`, `inningsNumber`, `target` | current innings info |
| `score` | `{runs, wickets, legalBalls, overs ("1.2"), runRate, complete}` (+ overlaystat copies) |
| `batters` | `[{id, name, runs, balls, fours, sixes, strikeRate, onStrike}]` — striker first |
| `rowBatters` | same rows in stable scorebar order |
| `bowler` | `{id, name, overs, runs, wickets, economy}` |
| `thisOver` | array of chip labels for the current over, e.g. `["1","4","wd","W","2nb"]` |
| `partnership` | `{runs, balls}` |
| `sixes` | sixes hit in the innings |
| `lastBall` | `null` or `{id, number, kind: 'ball'\|'four'\|'six'\|'wicket', runs, batter, bowler, dismissed, player: {name,runs,balls,fours,sixes}, how ("c Rahul b Chirag"), inningsFours, inningsSixes}` |
| `extras` | `{wides, noBalls, byes, legByes, penalty, total, detail}` |
| `oversRuns` | per-over `{over, runs, wickets}` |
| `battingStats` / `bowlingStats` | full scorecard rows |
| `fallOfWicketsHtml`, `battingCardHtml`, `bowlingCardHtml`, `squadAHtml`, `squadBHtml` | HTML tables (letters/`squadA`/`squadB` arrays also provided) |
| `lastSix` / `lastSixHtml`, `lastWicket` | last six balls `{label, kind}`; last wicket `{wicket, score, over, batter}` |
| `partnerships`, `powerplay` | `{runs, wickets, overs, runRate}` |
| `boundaries`, `bestBatter`, `bestBowler`, `playerOfMatch`, `projected`, `wicketsLeft` | aggregates |
| `runRateSeries` | `[{over, runs, rate}]` |
| `comparison` | `{first: {runs,wickets,legalBalls,overs,runRate,complete,boundaries,extras,teamName}\|null, second: {runs,wickets,overs,runRate,boundaries,extras,teamName}}` |
| `toss`, `tossWinner`, `tossDecisionText`, `resultText` | `"Ucs 12 won the toss and chose to bat"`, `"BAT FIRST"` |
| `matchDate`, `matchNumber`, `tournament: {name, short}`, `inningsLabel` (`"2ND INNINGS"`) | display metadata |

Live sample (fetched from `https://ticker.acticossportsandevents.com/api/live` — 4 live matches at the time of writing):

```json
{ "matchId": "9934080", "status": "live", "overs": 20, "venue": "Mumbai", "tournament": {"name":"Individual Matches","short":"INDIVIDUAL MATCHES"},
  "teamA": {"id":"…","name":"Ucs 12","shortName":"UCS"}, "teamB": {"id":"…","name":"Shon11","shortName":"SHO"},
  "battingTeamId":"…", "inningsNumber": 1, "target": null,
  "score": {"runs":23,"wickets":0,"legalBalls":8,"overs":"1.2","runRate":17.25,"complete":false},
  "batters": [{"id":"…","name":"Dhoni","runs":11,"balls":5,"fours":0,"sixes":1,"strikeRate":220,"onStrike":true},
              {"id":"…","name":"Henry","runs":12,"balls":3,"fours":3,"sixes":0,"strikeRate":400,"onStrike":false}],
  "bowler": {"id":"…","name":"Tanmay","overs":"0.2","runs":2,"wickets":0,"economy":6},
  "thisOver": ["2"], "partnership": {"runs":23,"balls":8}, "toss": "Ucs 12 won the toss and chose to bat" }
```

### 12.5 Control commands (overlay / scoring)

All under `/api`, auth = `x-admin-key: <ADMIN_KEY>` **or** a signed-in scorer/organiser Bearer token (or paired device token header `x-device-token`).

| Method & path | Body | Effect |
|---|---|---|
| `POST /api/matches/:id/balls` | `{ batterId, bowlerId, nonStrikerId?, runsBat?, extraRuns?, extraType?, isWicket?, wicketType? }` | appends one `ball_events` row to the current innings, rolls innings over on completion, broadcasts SSE `ball` with the new live view |
| `POST /api/matches/:id/graphic` | `{ graphic \| key: "<key>", transient?, hold?, duration? }` or `{ hide: true, graphic? }` | broadcasts SSE `graphic-control` `{matchId, key, transient, hold, duration}` to that match's overlays |
| `POST /api/matches/:id/intro` | `{ side: "A"\|"B", duration?, hide? }` | broadcasts SSE `team-intro` (or `team-intro-hide`) |
| `PUT /api/matches/:id/ticker` | `{ text }` | sets the per-match ticker line (`matches.ticker_text`) |
| `POST /api/broadcast/:id/score` | manual ball body | broadcasts a manually scored delivery |
| `POST /api/broadcast/:id/undo` | — | undoes the last manual ball |
| `POST /api/broadcast/:id/end-innings` | — | closes the first innings and creates the second |
| `POST /api/match` | snapshot (12.3) | full sync |

**Output URLs on the Crick-App backend:** `/overlay/?match=<id>` (built-in OBS overlay), `/output/obs/:matchId`, `/output/live/:matchId`, `/output/match/<token>` (stable link that follows the match's assigned theme, 302 → redirect target), `/<slug>/<matchId>` (imported package short link → controller).

### 12.6 API v1 scoring commands (current authoritative path)

| Method & path | Purpose |
|---|---|
| `POST /api/v1/matches/:id/lease` (auth) `{ ttlSeconds?, deviceId?, takeOver? }` | acquire the scorer lease → `{ lease: { epoch, … }, revision }` |
| `GET /api/v1/matches/:id/lease` (auth) | current lease + revision |
| `POST /api/v1/matches/:id/handover` (auth) `{ toUserId, ttlSeconds? }` | hand the lease to another scorer |
| `DELETE /api/v1/matches/:id/lease` (auth) | release the lease |
| `POST /api/v1/matches/:id/commands` (auth) | apply a scoring command (below) → `{ duplicate, commandId, type, revision, result, event }` |
| `POST /api/v1/matches/:id/finalise` (auth) | finalise the match → `resultText`, `revision` |
| `GET /api/v1/matches/:id/scorecard` | `{ matchId, revision, status, overs, resultText, updatedAt, innings: [{id, number, battingTeamId, bowlingTeamId, target, score: {runs, wickets, legalBalls, overs, runRate, complete}}] }` |
| `GET /api/v1/matches/:id/stream` | **SSE** (revisioned): first `event: snapshot` with the scorecard (or replay from `Last-Event-ID`), then `event: score.delivery` / `score.undo` / `score.correction` / `match.final` frames |
| `GET /api/v1/matches/:id/points-table` | `{ tournamentId, tournamentName, computedAt, rows: [{position, teamId, teamName, shortName, played, won, lost, tied, noResult, points, nrr, nrrText}] }` |
| `GET /api/v1/tournaments/:id/standings` | `{ tournamentId, rules, computedAt, rows }` |
| `GET /api/v1/matches/:id` | public match projection `{ match: { matchId, status, overs, venue, tournament, overlaySlug, overlayName, resultText, teamA, teamB, … } }` |
| Broadcast routes | `GET/PUT /api/v1/matches/:id/theme` (+ `POST …/theme/rollback`), `GET/POST /api/v1/matches/:id/outputs`, `DELETE /api/v1/outputs/:id`, `POST /api/v1/matches/:id/pairing`, `POST /api/v1/broadcast/pair`, `POST /api/v1/broadcast/device/refresh`, `GET /api/v1/matches/:id/devices`, `DELETE /api/v1/devices/:id` |

**Command envelope** (`POST /api/v1/matches/:id/commands`):

```json
{
  "commandId": "uuid-or-8-100-safe-chars",
  "expectedRevision": 42,
  "leaseEpoch": 3,
  "type": "DELIVERY",
  "payload": {
    "strikerId": "player-id", "nonStrikerId": "player-id", "bowlerId": "player-id",
    "batRuns": 4,
    "extraType": "none",
    "extraRuns": 0,
    "dismissal": null
  }
}
```

| `type` | `payload` |
|---|---|
| `DELIVERY` | `strikerId` (or `batterId`) **required**, `bowlerId` **required**; `nonStrikerId?`; `batRuns` integer 0–36 (default 0); `extraType` ∈ `none` \| `wide`/`wd` \| `noBall`/`nb` \| `bye`/`b` \| `legBye`/`lb` \| `penalty` (or `extras: ["wide"]` / `extras: [{type, runs}]`); `extraRuns` 0–20 (default 1 for extras; wides/no-balls are at least 1; bat runs are ignored unless `noBall`); `dismissal` `null` or `{ "type": "bowled" \| "caught" \| "lbw" \| "stumped" \| "runOut" \| "hitWicket" \| "retiredHurt" \| …, "dismissedPlayerId"?: striker default, "fielderId"?: … }` |
| `UNDO` | `{}` — voids the latest active delivery of the current innings (or reopens the previous innings if the 2nd has no balls yet) |
| `CORRECTION` | `{ "targetEventId": "e_…", "replacement"?: { …same shape as DELIVERY } }` — voids that delivery; a replacement can only replace the latest active delivery (void-only works for older ones) |

- Every command must match the current `expectedRevision` and `leaseEpoch` (conflicts return `409` with `REVISION_CONFLICT` / `EPOCH_STALE` etc.). Retrying the identical `commandId` is safe (returns the original result, `duplicate: true`).
- A committed command bumps `matches.revision`, inserts a `score_events` row, and fans out to the legacy overlay SSE (`event: ball` with the fresh live view) through `onScoreCommitted → broadcastLiveMatch`.
- **Run Crick-App locally:** `cd Crick-App/backend && npm install && npm run dev` (its `.env` uses the same direct PostgreSQL as Studio — `DATABASE_URL` from `cricket-motion-studio/.env`, `PGSSL=0`; no `SUPABASE_*` variables). Tables and migrations are applied automatically on boot. Check `GET http://localhost:4000/api/health`.

---

## 13. Crick-App → Studio mapping & bridge

The two systems speak different shapes. A small **bridge** (cron/poll or SSE listener) converts one Crick-App live view into a Studio `MatchState` and posts it to the Studio. This is the recommended way to make Studio templates show the real ActiScore score.

### 13.1 Which Studio match to feed

- **Simple:** reuse `match-1` (theme-neon-strike), `match-2` (royal), `match-3` (stadium), `match-4` (arena) — one Crick live match per studio match/theme. `POST /api/live/match-1 { match, graphic?, event? }` replaces it and broadcasts.
- **Many Crick matches:** create one Studio match per Crick match with `POST /api/matches { "themeId": "theme-neon-strike" }`, keep the returned `id` ↔ Crick `matchId` in the bridge config, and feed each with `POST /api/live/<studioId>`.
- The OBS output page for a theme uses the match whose `themeId` = that theme (or `?match=<id>`).

### 13.2 Field-by-field mapping

| Studio `MatchState` | From Crick-App live view | Notes |
|---|---|---|
| `id` | (studio match id — not the Crick id) | keep existing match id |
| `themeId` | (studio theme id) | leave as is |
| `tournament` | `tournament.name` | `"Individual Matches"`, `"Premier Cup"` … |
| `format` | `` `T20 · ${overs} overs` `` (or `T10 · …` for 10) | drives `projected` overs limit (`/t10/` → 10, else 20) |
| `venue` / `city` | `venue` / `''` | city not in live view |
| `date` | new Date().toISOString() | Crick has `matchDate` text |
| `status` | `liveView.status` (`live`, `completed` → `complete`) | |
| `statusText` | `liveView.resultText` when complete, else leave/derive | Studio computes equation itself |
| `teams[0]` | `teamA` → `{ id, name, shortName, color: numberToHex(color), color2: darken, logo: <from studio starter or a URL> }` | `teams[0]` = home; Crick `teamA`/`teamB` keep the same ids |
| `teams[1]` | `teamB` | |
| `players[]` | `GET /api/teams` (players per team: `id`, `name`, `role`) or `GET /api/state` | roles: `batter`→`Batter`, `bowler`→`Bowler`, `allRounder`→`All-rounder`, `wicketKeeper`→`Wicketkeeper` |
| `innings[current]` | `score.runs`, `score.wickets`, `score.legalBalls`, `target`, `battingTeamId`, `bowlingTeamId` | `bowlingTeamId` = the other team's id |
| `.batters[]` | `batters[]` → `{ playerId: id, runs, balls, fours, sixes, onStrike }` | order as given; striker has `onStrike: true` |
| `.bowler` | `bowler` → `{ playerId: id, overs, maidens: 0, runs, wickets, dots: 0 }` | economy computed by studio |
| `.partnershipRuns` / `.partnershipBalls` | `partnership.runs` / `.balls` | |
| `.recentBalls` | `thisOver` (reverse if you want newest-first) | chip labels ready for `this-over` |
| first innings (`innings[0]`) when `inningsNumber === 2` | `comparison.first` (`runs, wickets, overs, teamName`) | `balls` = ballsFromOvers(overs); `battingTeamId` = the other team |
| `currentInnings` | `inningsNumber` | |
| `target` | `liveView.target` | when innings 2 |
| `result` | `resultText` | |
| `winnerId` | the batting team if `resultText` says won, or the chasing team when target passed | for `match-result` |
| `tossWinnerId` / `tossDecision` | parse `toss` text, or `GET /api/matches/:id` → `match.toss_winner_id`, `toss_decision` | for `toss` / `team-intro` |
| `powerplay` | `powerplay` → `${runs}/${wickets}` | e.g. `"52/1"` |
| `featuredPlayerId` | `bestBatter.id` or `lastBall.player` → player id | player ids exist in `/api/teams` |
| `pointsTable[]` | `GET /api/v1/matches/:id/points-table` → `rows[]` → `{ position, teamId, teamName, teamShort: shortName, teamColor: team.color, played, won, lost, noResult, points, nrr, qualified: position <= 2 }` | empty if the match isn't a tournament fixture |
| `lastEvent` / `recentEvents[]` | derive from `lastBall`: `kind === 'four'` → `{type:'FOUR', title:'FOUR', kicker:'BOUNDARY · 4 RUNS', subtitle:'Cracked through the gap', player: lastBall.batter, detail: lastBall.player ? ...}`; `'six'` → SIX; `'wicket'` → `{type:'WICKET', title:'WICKET', kicker:'BREAKTHROUGH', subtitle: lastBall.how, player: lastBall.dismissed}` | the bridge also emits the event cue (below) |
| `officials`, `pitchReport`, `scheduleNote` | not in live view | optional; omit unless you have them |

### 13.3 Event → graphic cue mapping

| `lastBall.kind` | Studio `graphic` | Suggested `event` override |
|---|---|---|
| `four` | `event-four` | `{ type:'FOUR', title:'FOUR', kicker:'BOUNDARY · 4 RUNS', subtitle:'Cracked through the gap', player: lastBall.batter, detail: `${batting.short} · ${score.overs}`, ... }` |
| `six` | `event-six` | `{ type:'SIX', title:'SIX', kicker:'MAXIMUM · 6 RUNS', subtitle:'Launched over long-on', player: lastBall.batter, … }` |
| `wicket` | `event-wicket` | `{ type:'WICKET', title:'WICKET', kicker:'BREAKTHROUGH', subtitle: lastBall.how, player: lastBall.dismissed, … }` |
| `ball` | — | no event cue |

Cue by `POST /api/live/<studioId>` → `{ match, graphic: 'event-six', event: {...} }` (one call updates data **and** cues), or `POST /api/graphics/command`. Dedupe per ball with `lastBall.id` / `lastBall.number` so SSE reconnects never re-fire the same celebration.

### 13.4 Bridge example (Node, using SSE)

```js
// bridge/crick-to-studio.mjs  —  node bridge/crick-to-studio.mjs <crickMatchId> <studioMatchId> <themeId>
const CRICK = process.env.CRICK_BASE ?? 'https://ticker.acticossportsandevents.com';
const STUDIO = process.env.STUDIO_API ?? 'http://localhost:8787';
const [crickId, studioId, themeId] = process.argv.slice(2);

const hex = (n) => '#' + Number(n ?? 0).toString(16).padStart(6, '0');
const ballsFromOvers = (o) => { const [a, b] = String(o || '0.0').split('.').map(Number); return a * 6 + (b || 0); };
const ROLE = { batter: 'Batter', bowler: 'Bowler', allRounder: 'All-rounder', wicketKeeper: 'Wicketkeeper' };

const studioMatch = (await (await fetch(`${STUDIO}/api/matches/${studioId}`)).json()).data;   // keeps theme ids/logos/portraits
const teams = (await (await fetch(`${STUDIO}/api/matches/${studioId}`)).json()).data.teams;

let lastBallKey = null;

function toStudio(v) {
  const [a, b] = v.teamA.id === v.battingTeamId ? [v.teamA, v.teamB] : [v.teamB, v.teamA];
  // keep existing crests/colours from the studio match where ids match, otherwise use Crick data
  const team = (t, idx) => {
    const old = studioMatch.teams.find((x) => x.id === t.id) ?? teams[idx];
    return { ...old, id: t.id, name: t.name, shortName: t.shortName, color: old?.color ?? hex(t.color), color2: old?.color2 ?? hex(t.color) };
  };
  const home = team(v.teamA, 0), away = team(v.teamB, 1);
  const bat = v.battingTeamId === home.id ? home : away;
  const bowl = bat.id === home.id ? away : home;

  const players = new Map(studioMatch.players.map((p) => [p.id, p]));
  const player = (id, name, role) => players.get(id) ?? { id, name: name ?? id, shortName: name ?? id, teamId: bat.id, role: role ?? 'Player' };

  const cur = {
    number: v.inningsNumber, battingTeamId: bat.id, bowlingTeamId: bowl.id,
    runs: v.score.runs, wickets: v.score.wickets, balls: v.score.legalBalls, target: v.target ?? undefined,
    batters: (v.batters ?? []).map((b) => ({ playerId: b.id, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, onStrike: b.onStrike })),
    bowler: v.bowler ? { playerId: v.bowler.id, overs: v.bowler.overs, maidens: 0, runs: v.bowler.runs, wickets: v.bowler.wickets, dots: 0 } : undefined,
    partnershipRuns: v.partnership?.runs ?? 0, partnershipBalls: v.partnership?.balls ?? 0,
    recentBalls: [...(v.thisOver ?? [])].reverse().slice(-8),
  };
  const innings = v.inningsNumber === 2 && v.comparison?.first
    ? [{ number: 1, battingTeamId: bowl.id, bowlingTeamId: bat.id, runs: v.comparison.first.runs, wickets: v.comparison.first.wickets,
         balls: ballsFromOvers(v.comparison.first.overs), target: undefined, batters: [], partnershipRuns: 0, partnershipBalls: 0, recentBalls: [] }, cur]
    : [cur];

  const batter = v.batters?.find((b) => b.onStrike) ?? v.batters?.[0];
  const featuredId = (v.bestBatter?.id ?? batter?.id ?? studioMatch.featuredPlayerId);

  const event = v.lastBall && v.lastBall.kind !== 'ball' ? {
    type: v.lastBall.kind === 'four' ? 'FOUR' : v.lastBall.kind === 'six' ? 'SIX' : 'WICKET',
    title: v.lastBall.kind === 'four' ? 'FOUR' : v.lastBall.kind === 'six' ? 'SIX' : 'WICKET',
    kicker: v.lastBall.kind === 'four' ? 'BOUNDARY · 4 RUNS' : v.lastBall.kind === 'six' ? 'MAXIMUM · 6 RUNS' : 'BREAKTHROUGH',
    subtitle: v.lastBall.kind === 'four' ? 'Cracked through the gap' : v.lastBall.kind === 'six' ? 'Launched over long-on' : (v.lastBall.how || 'Timber. The crowd erupts.'),
    player: v.lastBall.kind === 'wicket' ? v.lastBall.dismissed : v.lastBall.batter,
    detail: `${bat.shortName} · ${v.score.runs}/${v.score.wickets} (${v.score.overs})`,
    at: new Date().toISOString(),
  } : undefined;

  return {
    match: {
      ...studioMatch, id: studioId, themeId,
      tournament: v.tournament?.name ?? studioMatch.tournament,
      format: `${v.overs === 10 ? 'T10' : 'T20'} · ${v.overs} overs`,
      venue: v.venue ?? '', city: studioMatch.city, date: studioMatch.date,
      status: v.status === 'completed' ? 'complete' : (v.status ?? 'live'),
      statusText: v.resultText || studioMatch.statusText,
      teams: [home, away], players: [...players.values()], innings, currentInnings: v.inningsNumber,
      target: v.target ?? undefined, result: v.resultText || undefined,
      winnerId: v.status === 'completed' ? (v.resultText?.startsWith(bat.shortName) ? bat.id : bowl.id) : undefined,
      powerplay: v.powerplay ? `${v.powerplay.runs}/${v.powerplay.wickets}` : studioMatch.powerplay,
      featuredPlayerId: featuredId,
      lastEvent: event, recentEvents: event ? [event, ...studioMatch.recentEvents].slice(0, 12) : studioMatch.recentEvents,
      updatedAt: new Date().toISOString(),
    },
    graphic: event ? (event.type === 'FOUR' ? 'event-four' : event.type === 'SIX' ? 'event-six' : 'event-wicket') : undefined,
    event,
    ballKey: v.lastBall ? `${v.lastBall.id ?? ''}:${v.lastBall.number ?? ''}:${v.lastBall.kind}` : null,
  };
}

async function push() {
  const v = await (await fetch(`${CRICK}/api/live/${crickId}`)).json();
  if (!v || !v.score) return;
  const out = toStudio(v);
  const fire = out.ballKey && out.ballKey !== lastBallKey && out.graphic;
  if (out.ballKey) lastBallKey = out.ballKey;
  await fetch(`${STUDIO}/api/live/${studioId}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ match: out.match, ...(fire ? { graphic: out.graphic, event: out.event } : {}) }),
  });
  if (fire) console.log('cued', out.graphic, out.event.player);
}

// Option A: poll every 1.5 s
await push(); setInterval(push, 1500);

// Option B: SSE — replace the poll with:
// const res = await fetch(`${CRICK}/api/matches/${crickId}/stream`);
// for await (const chunk of res.body) { if (String(chunk).includes('event: ball')) await push(); }
```

> The bridge reuses the studio match's existing crests/portraits for matching player/team ids. Players that exist only in Crick-App appear with their real names but no portrait until you add a portrait URL to that player (or upload via the Assets library).

### 13.5 Without a bridge (manual operator flow)

1. Open `http://localhost:5173/match` (Match Control) → pick the theme + match.
2. Edit teams/players/featured player in the desk (it PATCHes the match).
3. Press ball buttons or the event-library cues — they go through the same `score:ball` / `graphics:command` channels documented above.
4. Or use the Crick-App overlay for the legacy strip; the Studio output is the one with the 22 designed templates.

---

## 14. Cheat sheet

**Data**

```text
GET    /api/matches                       list
GET    /api/matches/:id                   one match
POST   /api/matches            {themeId}  create
PATCH  /api/matches/:id        {…fields}  shallow update (send whole arrays)  → match:update
POST   /api/matches/:id/state  {match, graphic?, event?}                      → match:update (+cue)
POST   /api/matches/:id/ball   {outcome}  0,1,2,3,4,6,W,WD,NB                 → match:update (+event cue)
POST   /api/live/:matchId      {match?, graphic?, event?}                     → match:update (+cue)
GET    /api/bootstrap                     whole workspace
```

**Cues**

```text
POST   /api/graphics/command   {themeId, graphic, matchId?, event?, scene?, nonce?}
Socket graphics:command        {themeId, matchId?, graphic, event?, scene?}
Socket score:ball              {matchId, outcome}
Socket match:push              {match}
iframe postMessage             {type:'cms:show'|'cms:hide'|'cms:replay'|'cms:replay-overlay'|'cms:replay-end', graphic?, event?}
window.CMS_OUTPUT              .show(key) .hide() .replay() .overlay() .out() .restore()
```

**Output**

```text
/output/theme-neon-strike?graphic=<key>&match=<matchId>[&scene=<name>&t=<sec>&debug=1&backdrop=1]
/output/theme-neon-strike/<key>
```

**Crick-App (ActiScore)**

```text
GET  /api/live                     all live views (real scores)
GET  /api/live/:id                 one live view
GET  /api/matches/:id/stream       SSE: hello / ball (live view)
GET  /api/matches/:id              match + innings + events + score
GET  /api/state                    teams, players, matches, innings, events, matchPlayers
GET  /api/teams                    teams + players [{id,name,role}]
POST /api/match                    legacy snapshot sync (app)
POST /api/matches/:id/balls        append delivery
POST /api/matches/:id/graphic      {graphic|key, hide?, transient?, hold?, duration?}
POST /api/matches/:id/intro        {side, duration?, hide?}
PUT  /api/matches/:id/ticker       {text}
POST /api/v1/matches/:id/lease     scorer lease → epoch + revision
POST /api/v1/matches/:id/commands  {commandId, expectedRevision, leaseEpoch, type: DELIVERY|UNDO|CORRECTION, payload}
GET  /api/v1/matches/:id/scorecard
GET  /api/v1/matches/:id/stream    SSE score.delivery / score.undo / score.correction / match.final
GET  /api/v1/matches/:id/points-table   rows → studio pointsTable
```

**Files this guide describes**

- Studio: `server/index.ts` (routes, sockets), `src/domain/match.ts` (`applyBall`, `buildMatchView`), `src/domain/graphics.ts` + `src/domain/replay.ts` (templates), `src/domain/components.ts` (blocks), `src/pages/Output.tsx` (output protocol), `src/renderer/GraphicsRenderer.tsx` (binding resolution, `this-over` chips).
- Crick-App: `backend/src/routes.js` (`liveView`, `snapshotView`, `/api/match`, `/api/live`, SSE, `/api/matches/:id/*`), `backend/src/overlaystats.js`, `backend/src/score.js`, `backend/src/v1/scoring.js`, `backend/src/v1/scoringRoutes.js`, `backend/src/v1/scoringRoutes.js` / `fixtureRoutes.js` (`points-table`), `backend/src/v1/broadcastRoutes.js`.
