# Cricket Motion Studio

A production-oriented cricket broadcast graphics studio: design complete broadcast identities, animate them, bind live match data, drive them from a match-control desk, render them as a transparent OBS browser source, and export validated theme packages that work independently of the editor.

```text
Design Studio  ──▶  Graphics Engine  ──▶  Live Output (OBS / WebSocket)
       │                   │
       └────────── Theme Package System ──────────┐
                        │                         │
                 Package Manager            Marketplace
```

## Run it

```bash
npm install
npm run dev
```

- Studio: `http://localhost:5173`
- API: `http://localhost:8787`
- Transparent output: `http://localhost:5173/output/theme-neon-strike?graphic=scoreboard`
- OBS Browser Source: use the output URL at **1920 × 1080**, background transparent.

Production:

```bash
npm run build
npm start          # serves API + built SPA on :8787
```

Local data is stored in `server/data/studio.json` (gitignored) unless Supabase is configured, in which case Supabase is the primary store and the JSON file is a crash-safe mirror. Delete the mirror or use **Settings → Reset demo** to reseed.

Optional vision review: copy `.env.example` to `.env` and set either a free local **Ollama** model or a **Gemini** free-tier key. Nothing is required for the deterministic local analyser.

## Deploy on Render

The API and the built SPA ship as **one** Render Web Service. Express serves `dist/` and `/api` from the same origin, so there is no separate static site or CORS proxy to configure. `render.yaml` is included.

### Blueprint (recommended)

1. Push this repository to GitHub.
2. Render Dashboard → **New → Blueprint** → select the repo. Render reads `render.yaml`.
3. When prompted, paste the Supabase keys:
   - `SUPABASE_URL` — `https://<project-ref>.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` — the public `sb_publishable_…` key
   - `SUPABASE_SECRET_KEY` — the `sb_secret_…` key (server only)
4. Click **Apply**. Render runs:
   - Build: `npm ci --include=dev && npm run build`
   - Start: `npm start` (`tsx server/index.ts`, serving `dist/` + API)
   - Health check: `/api/health`

`render.yaml` requests a **Starter** instance with a 1 GB disk mounted at `/var/data` (`STUDIO_DATA_DIR`). That disk holds the JSON mirror, not the primary data — Supabase is the source of truth. On the **Free** plan there is no persistent disk and the service sleeps after inactivity, so use Starter for live output.

### Manual Web Service

| Setting | Value |
|---|---|
| Environment | Node |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | `22` (`NODE_VERSION=22.11.0`) |

Add the same environment variables, plus optionally `STUDIO_DATA_DIR=/var/data` if you attach a disk.

### After deploy

- Studio: `https://<service>.onrender.com`
- OBS browser source: `https://<service>.onrender.com/output/theme-neon-strike?graphic=scoreboard`
- Confirm `/api/health` returns `"storage":"supabase"` and `"transport":"supabase"`.

Notes for production:

- Supabase Realtime is an outbound WebSocket; Render supports WebSockets, and Socket.IO runs on the same service as a fallback.
- Render terminates TLS in front of the service; `HOST=0.0.0.0` and the injected `PORT` are already handled by the server.
- This build supports team accounts (see below). Keep `STUDIO_AUTH=off` for a trusted single-operator workspace, or leave accounts on before exposing the studio publicly.
- Render Free instances sleep. A sleeping service is unacceptable for a live broadcast; keep the instance always-on.

## Direct PostgreSQL (self-hosted)

If you run your own PostgreSQL server instead of Supabase, set `DATABASE_URL` and apply the bundled schema once:

```bash
psql "$DATABASE_URL" -f server/sql/postgres.sql
```

```env
DATABASE_URL=postgres://postgres:password@127.0.0.1:5432/cricket_studio
STUDIO_AUTH=off            # single-operator workspace; team accounts need Supabase Auth
```

- The server talks to PostgreSQL directly (`server/postgres.ts`) using the same `studio_records` / `studio_events` document store as the Supabase backend — no PostgREST, RLS or Supabase project needed.
- Live fan-out runs over the built-in Socket.IO transport; the `studio_events` table still records every broadcast.
- Supabase wins when both are configured. To switch from a JSON mirror or Supabase export, run `npm run db:import` (defaults to `server/data/studio.json`; pass another file with `npm run db:import -- path/to/studio.json`). The target is made to mirror that file.
- Team accounts, sharing and presence stay Supabase-only. Check connectivity with `GET /api/supabase/status` or **Settings → Database**.

## Supabase database + realtime

Supabase is the production data plane. When it is configured the API hydrates the workspace from Postgres on boot, mirrors every mutation back, and fans every cue out through Supabase Realtime. Without keys the app runs exactly as before on the local JSON store.

1. Create a Supabase project.
2. Open the SQL editor and run [`supabase/schema.sql`](supabase/schema.sql). It creates:
   - `public.studio_records` — one row per theme, match, listing, asset, version, template, reconstruction and the workspace settings.
   - `public.studio_events` — append-only realtime log used to broadcast `match:update`, `theme:update`, `graphics:command` and `data:invalidate`.
   - RLS (service-role-only workspace rows, read-only event log for anon), the `supabase_realtime` publication entry and an event-prune function.
3. Add the keys to `.env`:

```env
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...   # server only — never exposed to the browser
SUPABASE_ANON_KEY=...           # public; powers browser realtime subscriptions
```

4. Verify with `npm run db:check`, then `npm run dev`. The console reports `Storage → Supabase` and `Realtime → Supabase (studio_events)`.

For a local stack instead of a hosted project:

```bash
npx supabase start     # applies supabase/migrations and prints the URL + keys
```

Put the printed `API URL`, `anon key` and `service_role key` into `.env.local`. `supabase/schema.sql` is the same SQL for a hosted project's SQL editor; the migration copy keeps `supabase start` and `supabase db reset` reproducible.

How it behaves:

- **Writes** stay synchronous in memory and are diffed per collection, then upserted/deleted in batches in the background. A local JSON mirror is still written on every change, so the studio boots on the mirror if Supabase is unreachable.
- **Realtime** is an `INSERT` subscription on `studio_events`, not a long-lived server websocket. Remote OBS machines, control tablets and a second studio window all receive the same cues. `theme:update` carries only `{id, updatedAt}` and clients refetch the full document, keeping messages small.
- **Transports**: Socket.IO remains connected as the low-latency local path and as a complete fallback. The shared event bus deduplicates by nonce/`updatedAt`, so a client subscribed to both never replays a cue twice.
- **REST** `POST /api/graphics/command` is transport-neutral and is used automatically when the socket is down.
- **Status**: `GET /api/health`, `GET /api/supabase/status` and `GET /api/realtime/config`; Settings shows the connection, tables and subscription state.

The `prisma/schema.prisma` model remains as the normalized reference for a future relational split; this build uses a document store so the existing StudioDB shapes survive the move unchanged.

## Team accounts and shared themes

Accounts use Supabase Auth, so a teammate signs in as themselves instead of opening your workspace.

- **Sign-in** — email + password. Auth turns on automatically when Supabase is configured. Set `STUDIO_AUTH=off` to keep the original single-operator workspace.
- **Sign-up** — open by default. Set `STUDIO_SIGNUP=invite` to allow only invited emails (or `STUDIO_OWNER_EMAIL`) to create an account.
- **First owner** — themes that existed before accounts have no owner. The first account to sign in adopts them; set `STUDIO_OWNER_EMAIL` to pin that to your address.
- **Sharing** — open a theme → **Share**. The owner can invite by email as **editor** or **viewer**, change roles, remove access or cancel an invite. If the person has not signed up yet the invite is held and applied on their first sign-in.
- **Read-only** — viewers get a full-screen review surface with graphic switching and replay, but no editor controls. The API also rejects their writes with `403 READ_ONLY`.
- **Live edits** — autosaves publish `theme:update`; every open editor reloads the canvas, and presence shows who is in the theme. If a teammate saves while you have unsaved edits the header offers **Teammate changes · Load** instead of silently overwriting.
- **OBS output stays public** — output URLs are unlisted links. `/output/<theme>` reads `/api/output/...` without an account, while studio data and theme writes require sign-in.

Access metadata lives in the existing `studio_records` collection (`profiles`, `themeOwners`, `themeMembers`, `themeInvites`), so no extra tables or migrations are needed beyond `supabase/schema.sql`.

```env
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=   # browser-safe (anon key alias)
SUPABASE_SECRET_KEY=        # server only (service role alias)
STUDIO_AUTH=on
STUDIO_SIGNUP=open          # or invite
STUDIO_OWNER_EMAIL=you@studio.tv
```

## Deploy on Render

The repo ships a [`render.yaml`](render.yaml) blueprint. Push to GitHub, then in Render choose **New → Blueprint**, select the repo, and apply. It creates one Node web service that:

- builds with `npm ci --include=dev && npm run build` (Vite SPA → `dist/`),
- starts with `npm start` (`tsx server/index.ts`) and serves `dist/` and `/api` from one origin,
- exposes `/api/health` as the health check,
- mounts a 1 GB disk at `/var/data` and points `STUDIO_DATA_DIR` there.

Manual equivalent, if you prefer configuring the service by hand:

| Setting | Value |
|---|---|
| Runtime | Node |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Disk mount path | `/var/data` |
| `STUDIO_DATA_DIR` | `/var/data` |
| `NODE_VERSION` | `22.12.0` |

`PORT` is provided by Render and the server binds `0.0.0.0`, so no port configuration is needed. Socket.IO runs over the same origin, so `https://<service>.onrender.com/output/<themeId>?graphic=scoreboard` works directly as an OBS browser source over `wss`.

Notes:

- **Disks require a paid instance type.** On the free plan the service has an ephemeral filesystem: remove the `disk:` block, mount nothing, and expect `studio.json` to reset on every deploy or restart. Free instances also spin down after inactivity, which is not suitable for live match control or an OBS source.
- Keep the service at **one instance**. The JSON store is a single-writer file and Render disks are not shared across instances.
- `server/data/studio.json` is gitignored, so the first boot seeds the demo workspace (`server/seed.ts`) into the mounted disk.
- Vision and payment keys are optional; leave them blank to run the local analyser and evaluation licences.

## What is included

- **Dashboard** with live-rendered theme preview, signal path, recent activity, match quick-fire and demo marketplace ledger.
- **Leaderboard** at `/leaderboard` — a dark, mobile-style rankings surface with Overall, Women’s and Team categories, Leather/Tennis/Box cricket tabs, format filters, verified player cards, ranked team crests and update footer.
- **Discover** at `/discover` — BCCI-inspired broadcast collections plus every starter and saved template. Collections can be added to the workspace as complete 22-graphic themes, and individual graphics can be copied into the current theme. All BCCI-inspired packs are original, unofficial designs with no official board, team, tournament or broadcaster marks.
- **Four complete original starter themes** — Neon Strike, Royal Premier, Stadium Edge, T20 Arena. Each has 22 graphics including a dedicated **Replay IN**, transparent **Replay overlay** and **Replay OUT** stinger, distinct layout language, fonts, palettes and motion.
- **Design Studio** with a real layer stack, drag/resize/rotate canvas, multi-select, snapping, safe areas, zoom/pan, undo/redo, autosave, align/distribute, group/ungroup, lock/hide, SVG paths, multi-stroke, gradients, per-corner radii, shadows, glow, typography, data bindings and keyframes.
- **Template library** with blank canvases (16:9, 9:16, 1:1), all generated starter layouts, layouts imported from another theme, and **My Templates** — save any finished graphic as a reusable template that can be inserted into any theme.
- **Image to Theme generator** — upload one or more broadcast references, analyse palette and geometry, review editable layer detection, reconstruct the uploaded layouts as native HTML/SVG layers, then generate the complete 22-graphic theme, motion and validated ZIP. A server-side vision-provider boundary supports OpenAI or Anthropic; the deterministic local analyser keeps the entire workflow usable without a key.
- **Animation Studio** with a keyframe timeline, per-layer tracks, easing curves, drag editing, presets and event choreography.
- **Match Control** with ball-by-ball scoring, score/batter/bowler/team editing, graphic cue buttons, event triggers, output scene URLs and an external score adapter.
- **Graphics Engine** for HTML/CSS/SVG rendering with GSAP-driven timelines and live data resolution.
- **Package Manager** with real ZIP export, ZIP import, manifest validation, version snapshots, generated cover art and a standalone renderer inside every package.
- **Marketplace** with animated previews, listings, filters, reviews, purchase/licence records, a demo ledger, a creator studio, version management and a real payment-provider boundary.
- **Assets Library** with original crests, portraits, backgrounds and icons, uploads and licence reminders.
- **Settings** for workspace, output, external API, keyboard, storage and integrations.

## Image to Theme generator

Open **Generate** in the rail, or use **From image** on the dashboard, themes page or studio header.

The eight-step workflow is deliberately explicit:

1. **Upload** — drag in one to eight PNG/JPG/JPEG/WEBP references and assign a graphic type to each. Generic uploads start as **style reference only** and analysis is disabled until at least one real graphic type is selected, so a Playing XI screenshot can never silently become a scoreboard ticker.
2. **Analyse** — local pixel analysis extracts palette, panel bounds, accent rules, luminance, density and visual hierarchy. If a vision provider is configured, a structured plan refines the design language and region labels.
3. **Review** — compare the source and live reconstruction side by side, overlay or difference blend; change the assigned graphic type and re-detect the layout; edit the palette, canvas, font direction, panel geometry and corner radius; inspect detected layers, components, confidence and inferred properties.
4. **Theme** — the uploaded layout becomes one graphic, and all remaining graphics are built from the same design system with purpose-built layouts for their format. Split scoreboards with two team panels and a VS badge are rebuilt as angled split panels plus a stat ticker; single-bar scoreboards keep the single-bar form. Playing XI references use a team block with 6+5 player cards, not a generic full-screen table.
5. **Motion** — every graphic receives editable one-shot tracks. Transient graphics auto-exit; scoreboards and summaries hold.
6. **Validate** - the generated archive is parsed and checked before export. The report covers the manifest, theme, all 22 graphic documents, animations, components, assets, sample data, relative paths and renderer dependencies.
7. **Studio** — open any generated graphic in the existing Design Studio. Changes are saved to the same theme document.
8. **Export** — download the validated ZIP, or open Package Manager for versioning and history.

Intermediate sessions (references, analyses, options, generated theme, validation summary) are persisted through `/api/reconstructions`, so an interrupted study can be reopened from the recent-studies list.

### Vision providers

Keys stay on the server. Paid and free providers are supported:

```env
# Paid / hosted
OPENAI_API_KEY=
OPENAI_VISION_MODEL=gpt-4o-mini
ANTHROPIC_API_KEY=
ANTHROPIC_VISION_MODEL=claude-3-5-sonnet-latest

# Free hosted tier
GEMINI_API_KEY=
GEMINI_VISION_MODEL=gemini-3.5-flash-lite

# Free and fully local (recommended for privacy)
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_VISION_MODEL=qwen2.5vl:7b

# OpenCode Go — DeepSeek V4.1 Flash 1017 supports image input
OPENCODE_API_KEY=
OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
OPENCODE_VISION_MODEL=deepseek-v4.1-flash

# optional when several providers are configured
RECONSTRUCTION_PROVIDER=opencode
```

**Ollama** is the no-key option: install Ollama, pull a vision model (`ollama pull qwen2.5vl:7b` or another model you have), then set `OLLAMA_VISION_MODEL` and restart the server. Images stay on the machine. **Gemini** has a free API tier from Google AI Studio; rate limits and Google's data terms apply. **OpenCode Go** can use `deepseek-v4.1-flash` through its OpenAI-compatible endpoint; the model supports JPEG/PNG/GIF/WEBP input and requires a Go personal API key. OpenAI and Anthropic remain available if you already have keys.

Without a provider the generator explicitly reports **Local pixel analysis** and continues with the deterministic reconstruction workflow. Provider failures return a visible warning and keep the local plan; the UI never pretends that a vision model ran.

The reconstruction never embeds the uploaded screenshot as the final graphic. It creates independent rectangle, text, image, polygon, path and line elements with IDs, bindings, styles and editable motion tracks. Text stays bound to the live match data; exact wording and detailed curves are corrected in Design Studio.

## Architecture

```text
src/
  domain/            Pure TypeScript data + graphics model
    types.ts         Entities, themes, graphics, elements, animations
    themes.ts        Four starter themes + theme factory
    graphics.ts      Data-bound component builders (22 graphics)
    reconstruction.ts Reference plans, palette/typography inference helpers and layout builders
    reconstructionClient.ts Browser image compression, pixel analysis and region detection
    motion.ts        One-shot entrance/exit generator for reconstructed graphics
    scene.ts         Element/paint/keyframe primitives
    animations.ts    Easing, keyframe sampling, presets
    match.ts         Cricket state machine + match view resolver
    components.ts    Reusable studio blocks
    packageSchema.ts Zod manifest + package validation
  renderer/
    GraphicsRenderer.tsx  Shared editor/preview/output renderer
  store/editorStore.ts   Zustand editor document + history
  components/studio/     Canvas, layers, inspector, timeline
  lib/packageIO.ts       ZIP export/import + standalone renderer
  pages/                 Dashboard, Themes, Studio, Animation, Match, Packages, Marketplace, Assets, Settings, Output
server/
  index.ts           Express + Socket.IO API
  supabase.ts        Supabase document store + realtime event publisher
  reconstruction.ts  Vision-provider abstraction + structured plan normalisation
  store.ts           Supabase-backed store with atomic local JSON mirror
  seed.ts            Demo workspace
  data/              Runtime mirror (gitignored)
supabase/
  schema.sql         Tables, RLS, grants and realtime publication
prisma/schema.prisma PostgreSQL production model
```

### One renderer, three surfaces

`GraphicStage` resolves a `Graphic` document and a `matchView` data object. It is used by:

1. the design canvas,
2. previews and match control,
3. the transparent `/output/...` route,
4. the standalone renderer embedded in exported ZIPs (separate vanilla implementation, same document).

Text layers bind to dot paths such as `home.score`, `match.required`, `batter.runs`, `featured.name`, `points.0.team` or `event.title`. Inline `{tokens}` resolve inside any text string. Unknown values fail soft (blank), so missing match data never crashes a live output.

### Data model

The domain separates:

| Layer | Entities |
|---|---|
| Match data | `MatchState`, `Team`, `Player`, `InningsState`, `MatchEvent`, `PointsRow` |
| Graphics | `Graphic`, `SceneElement`, `ElementStyle`, `Paint`, `Stroke` |
| Motion | `AnimationTrack`, `Keyframe`, `AnimProps`, easing |
| Theme | `Theme`, palette, fonts, archetype, metadata |
| Package | manifest, component list, asset references, compatibility, licence |
| Commerce | `Listing`, `Purchase`, `LicenseRecord`, `Review` |

The PostgreSQL target model is in [`prisma/schema.prisma`](prisma/schema.prisma). The running studio persists through Supabase (`studio_records`, one JSONB document per entity) with the same shapes, and falls back to an atomic local JSON mirror. See [Supabase database + realtime](#supabase-database--realtime).

## Broadcast layer architecture

Every graphic belongs to one logical layer group. The renderer draws groups in this order; the controller uses the same groups to resolve suppression and restoration. Video layers are owned by the external video compositor — the HTML renderer stays transparent wherever footage is expected.

| Group | Priority | Responsibility |
|---|---:|---|
| `BACKGROUND` | 0 | Fallback plate |
| `VIDEO` | 100 | Live camera / replay footage (external) |
| `VIDEO_EFFECTS` | 300 | Masks and video effects |
| `PERSISTENT` | 400 | Scoreboard and ticker |
| `MATCH_INFORMATION` | 500 | Partnership, stats, match info |
| `PLAYER_INFORMATION` | 600 | Batter, bowler and team reveals |
| `FULLSCREEN` | 700 | XI, scorecards, summaries, result |
| `EVENT` | 800 | FOUR / SIX / WICKET / milestone |
| `REPLAY` | 900 | Replay label and replay metadata |
| `SPONSOR` | 1000 | Sponsor rotations |
| `TRANSITION` | 1100 | Replay IN / OUT and scene wipes |
| `EMERGENCY` | 1200 | Technical-difficulty override |

`src/domain/broadcast.ts` owns the hierarchy, the visibility matrix, per-group declarations (exclusive, suppresses, duration policy, interruption, queue and restoration), the lifecycle state machine, the replay sequence state machine and the OBS scene tree. `resolveLayerPlan()` is the conflict authority: highest priority wins, exclusive groups suppress their declared children, and emergency overrides everything.

Open **Layers** in the rail (`/broadcast`) to inspect the hierarchy, scrub the replay stinger, inspect its declaration, read the visibility matrix and see the OBS tree. Every graphic remains an ordinary theme document, so the same rules apply to custom templates.

### Replay sequence

Replay is split into three editable graphics instead of one flat card:

```text
Replay IN        TRANSITION · animation duration · full coverage 0.95–2.45s · cut 1.40s
Replay overlay   REPLAY     · external duration      · transparent lower third
Replay OUT       TRANSITION · animation duration · full coverage 0.30–1.55s · cut 0.80s
```

The execution contract is:

1. Receive the replay request and confirm the footage source is ready.
2. Suppress conflicting groups (event, full-screen, match/player info).
3. Play **Replay IN**. When coverage is reached, emit the replay switch event.
4. Hold coverage for an acknowledgement or the configured timeout.
5. Switch the video source, finish Replay IN and show the transparent overlay.
6. Wait for actual replay playback completion — never assume the footage matches the animation duration.
7. Play **Replay OUT**, emit the live switch event at its cut point, finish the transition.
8. Restore only permitted live layers and re-render the latest score.

The output route runs this sequence and emits `postMessage` events at the exact cut point:

```js
// control -> output
iframe.contentWindow.postMessage({ type: 'cms:replay' }, '*');
iframe.contentWindow.postMessage({ type: 'cms:replay-end' }, '*');

// output -> control (inside the configured coverage window)
// { type: 'cms:replay-in', themeId }
// { type: 'cms:replay-switch', graphic: 'replay-in', at: 1.4 }
// { type: 'cms:replay-active', themeId }
// { type: 'cms:replay-out', themeId }
// { type: 'cms:live-switch', graphic: 'replay-out', at: 0.8 }
// { type: 'cms:live', themeId }
```

`?graphic=replay-in&debug=1` shows the coverage window and cut point on the debug strip. The same events are dispatched as a `cms:broadcast` DOM event for a local controller. Coverage windows live in `src/domain/replay.ts` (`REPLAY_TIMINGS`) and are stored on each graphic as `coverage: { start, end, switchAt, source }`, so the editor can retime them per theme.

The reference specification, resting coordinates, storyboard and honest validation report are in [`replay-reference/instructions.md`](replay-reference/instructions.md) and [`replay-reference/reconstruction-report.md`](replay-reference/reconstruction-report.md). Run the replay QA capture and sequence assertion with:

```bash
STUDIO_URL=http://localhost:5173 THEME=theme-neon-strike npm run qa:replay
```

## Package format

```text
cricket-theme-package/
  manifest.json
  theme.json
  preview/cover.svg
  graphics/
    scoreboard/scoreboard.json
    replay-in/replay-in.json
    replay-overlay/replay-overlay.json
    replay-out/replay-out.json
    batting-summary/batting-summary.json
    ...
  animations/animations.json
  components/components.json
  assets/
    images/asset-01.svg ...
    fonts/README.md
    logos/README.md
  data/sample-match.json
  renderer/index.html
  renderer/renderer.js
  README.md
```

Every exported package includes a self-contained renderer:

```text
renderer/index.html?graphic=scoreboard
renderer/index.html?graphic=event-six
```

It plays each graphic once and stops by default, and supports URL graphic selection, ←/→ cycling, `R` replay, and `postMessage`:

```js
iframe.contentWindow.postMessage({ type: 'cms:show', graphic: 'event-wicket' }, '*');
iframe.contentWindow.postMessage({ type: 'cms:replay' }, '*');
iframe.contentWindow.postMessage({ type: 'cms:replay-end' }, '*');
```

Manifest schema version `1.0` is validated with Zod on import and before publication. Required components: scoreboard, compact scoreboard, **Replay IN / Replay overlay / Replay OUT**, batting/bowling summaries, player/team intros, comparison, XI, points table, toss, result, match info and four event graphics. The replay stinger is included with every starter theme and packaged alongside them. Generated packages also declare supported resolutions, animation file/track counts, renderer requirements and reconstruction provenance.

The exporter inspects the actual ZIP after writing it: required files, JSON syntax, all graphic documents, unique element IDs, animation target references, component trees, bundled image paths, sample data and renderer dependency links. The report is **advisory**: it is shown in Package Manager and on the export toast, but it never blocks a download, so work-in-progress themes can always be exported. Missing built-in components are reported as warnings instead of hard errors.

## Live data API

> **Full reference:** [`docs/LIVE-DATA-GUIDE.md`](docs/LIVE-DATA-GUIDE.md) — every REST / Socket.IO / postMessage command, all 30+ `matchView` bindings, the binding table for each of the 22 templates and blocks, plus the Crick-App (ActiScore) backend data shapes and a bridge to feed real scores into the studio.

### REST

```http
POST /api/live/:matchId
Content-Type: application/json

{
  "match": { "...full MatchState": true },
  "graphic": "event-six",
  "event": {
    "type": "SIX",
    "title": "SIX",
    "player": "Arjun Rehan",
    "subtitle": "Over long-on",
    "detail": "NOVA 184/4 (18.2)"
  }
}
```

Also available:

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/bootstrap` | Entire workspace |
| `GET/POST/PATCH/DELETE` | `/api/themes` | Theme documents |
| `POST` | `/api/themes/:id/duplicate` | Duplicate identity |
| `GET/POST` | `/api/themes/:id/versions` | Version snapshots |
| `GET/POST` | `/api/matches` | Matches |
| `PATCH` | `/api/matches/:id` | Partial match update |
| `POST` | `/api/matches/:id/state` | Full state + optional graphic |
| `POST` | `/api/matches/:id/ball` | Apply a delivery and trigger event |
| `GET/POST` | `/api/listings` | Marketplace |
| `POST` | `/api/listings/:id/reviews` | Reviews |
| `POST` | `/api/purchases` | Licence issuance / payment boundary |
| `GET/POST/DELETE` | `/api/assets` | Asset library |
| `GET/POST` | `/api/templates` | My Templates library |
| `PATCH/DELETE` | `/api/templates/:id` | Update or remove a saved template |
| `GET` | `/api/reconstruction/providers` | Vision-provider availability |
| `GET` | `/api/realtime/config` | Supabase URL + anon key for browser Realtime |
| `GET` | `/api/supabase/status` | Database, realtime and table health |
| `POST` | `/api/graphics/command` | Transport-neutral graphic cue (persisted + fanned out) |
| `POST` | `/api/reconstruction/analyze` | Server-side structured vision analysis |
| `GET/POST` | `/api/reconstructions` | Preserved image-to-theme sessions |
| `GET/PATCH/DELETE` | `/api/reconstructions/:id` | Resume, update or remove a session |
| `POST` | `/api/packages/validate` | Theme + manifest validation |
| `POST` | `/api/exports` | Export audit record |
| `GET/PATCH` | `/api/settings` | Workspace defaults |

### Socket.IO

Client → server:

```text
output:join      { themeId, matchId, scene? }
studio:join      { themeId }
match:push       { match }
score:ball       { matchId, outcome }
graphics:command { themeId, matchId, graphic, event?, scene?, nonce? }
```

Server → client:

```text
graphics:command  { themeId, matchId, graphic, event, nonce }
match:update      MatchState
theme:update      Theme
match:ack         { id, updatedAt }
```

Each output joins `theme:<id>` and `match:<id>`. Pass `?scene=lower-third` to isolate a scene; commands with the same `scene` target only that output.

With Supabase configured, the same four topics are also published to `studio_events` and delivered to browsers through Realtime. The client bus deduplicates the two transports, so both can run at once.

## OBS setup

1. Add **Browser Source**.
2. Width `1920`, height `1080`.
3. URL: `http://localhost:5173/output/theme-neon-strike?graphic=scoreboard`.
4. Uncheck “Shutdown source when not visible”.
5. Enable “Refresh browser when scene becomes active”.
6. Keep the page background transparent; put the source above your camera.
7. Drive it from **Match Control** or `POST /api/live/:matchId`.

The output route has no editor chrome, no scrollbars and no backdrop. Use `?backdrop=1` only for local testing, `?t=4` to freeze a still frame, and `?debug=1` to show connection status. Add `?scene=lower-third` to isolate a scene; commands sent with the same scene target only that output.

## Motion behavior

Every preview and live output plays **once** and stops. Nothing loops in the background.

- **In + Out** in Animation Studio or the timeline adds an entrance, a hold and an exit to selected layers (or all visible layers when nothing is selected).
- **Out** adds or replaces just the exit.
- Transient full-screen graphics (events, player/team intros, results, breaks, toss, match info) ship with an automatic outro. Persistent scoreboards and summaries hold on screen until cued off.
- Theme cards and marketplace cards show a still frame so they do not re-animate on hover.

## Payments

Payments are **not faked**. Paid checkout requires a provider:

```env
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

Without a key, `POST /api/purchases` for a paid listing returns `501 PAYMENT_PROVIDER_REQUIRED` with the configuration boundary, and the marketplace offers a clearly labelled **evaluation licence** (`Evaluation only — not cleared for broadcast`). Free listings issue a licence immediately. Implement `POST /api/checkout` against your provider and write the resulting `purchase` and `license` records.

## Production notes

- Replace the JSON mirror with object storage for assets; data URLs are convenient for local development but large for production catalogues.
- Keep the Supabase service role key server-side and add authentication/tenancy before exposing the studio or API publicly. This build is a single-operator local workspace.
- Fonts are open-source Google Fonts. Self-host them for offline broadcast and verify licences before distribution.
- Bundled crests, portraits, teams and players are original placeholders. They are not official marks. Verify all third-party assets before broadcast.
- Use a wired connection and a dedicated machine for live output; test your OBS scene before going on air.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Vite + API with hot reload |
| `npm run build` | Typecheck and production build |
| `npm start` | Serve `dist/` + API on `:8787` |
| `npm run typecheck` | TypeScript only |
| `npm run test:package` | Build a ZIP in memory, inspect it and re-import it |
| `npm run test:live` | Exercise Socket.IO, scoring, reviews and licence boundaries |
| `npm run db:check` | Verify Supabase tables, anon read access and realtime readiness |
| `npm run test:realtime` | Subscribe as anon and assert a cue arrives over Supabase Realtime |
| `npm run qa` | Browser smoke pass of core screens (Chrome; adjust the executable path) |

Review captures and package-test output are working material and gitignored.

---

Original work. No official cricket board, league, broadcaster or team marks are included or implied.
