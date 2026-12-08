# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: React 18 + TypeScript + Vite + Tailwind CSS, Zustand editor state, TanStack Query for server state, GSAP for broadcast animation, Node/Express + Socket.IO API, Supabase Postgres + Realtime persistence with an offline JSON mirror and a documented Prisma/PostgreSQL production boundary. The brief pinned this stack; existing repository conventions are preserved (new app lives beside the legacy Flutter scoring app and does not modify it).

## Users

Primary: cricket broadcast designers, streaming producers, club and franchise media teams, and independent graphics creators. They work at a desktop workstation before and during a live match, often with OBS or a hardware playout system, and need to author a complete on-air identity quickly, then operate it under time pressure.

Secondary: marketplace buyers (streamers, production houses, regional broadcasters) who need a validated, ready-to-use theme package with a license.

## Product Purpose

Cricket Motion Studio designs, animates, packages, previews and sells complete cricket broadcast graphics systems. Success means a producer can create a theme from scratch, edit every visual element, author motion, bind live match data, drive it from a match-control desk, open an OBS browser source, and export a package that renders independently.

## Positioning

Most cricket overlay tools sell a fixed scoreboard with a colour picker. Cricket Motion Studio treats the entire broadcast identity — scoreboard, summaries, player and team reveals, standings, match events, typography, motion and assets — as one editable, versioned, portable package. The same data-bound renderer powers the editor, live output and exported package, so design truth and on-air truth cannot drift.

## Operating Context

- Desktop-first authoring at 1440–1920px, later used on a second display.
- Live operation from a match-control panel while the output runs in OBS at 1920×1080 with a transparent background.
- Score data can be entered manually or pushed by an external scoring system over HTTP/WebSocket.
- Theme packages are exchanged as ZIP files between installations and sold on the marketplace.
- Broadcast graphics use large type and a transparent canvas; editor chrome is compact, light and precise, with dark preview monitors for on-air fidelity.

## Capabilities and Constraints

- Visual editor with layers, groups, SVG paths, gradients, per-corner radii, multiple strokes, shadows, typography, transforms, alignment, undo/redo, autosave and keyboard shortcuts.
- Keyframe timeline with easing, presets and per-event choreography.
- Full cricket component library and four complete original starter themes with distinct layouts and motion languages, including replay and live event graphics.
- Reusable template library: blank broadcast canvases, generated starter layouts, cross-theme imports, and user-authored templates saved from the studio and available in every theme.
- In-app leaderboard: dark mobile-style rankings for Overall, Women’s and Team categories, Leather/Tennis/Box cricket formats, player and team filters, verified badges, ranked cards and update status.
- Discover library: original BCCI-inspired broadcast collections (unofficial; no protected board or team marks), starter themes, and all saved templates. Complete collections can be added to the workspace, and individual graphics copied into the active theme.
- Image-to-theme reconstruction: upload broadcast references, analyse palette and geometry, review editable layer detection, rebuild native HTML/SVG layers, generate the full theme and motion, and validate the resulting package. Vision providers are a server-side optional boundary; deterministic local analysis is the offline fallback.
- Data-bound graphics: one renderer resolves match data for preview, live output and export.
- Output route designed for OBS Browser Source; WebSocket and REST data adapters.
- ZIP package export/import with manifest validation, versioning and license metadata.
- Marketplace with listings, reviews, purchases and seller tools; payment provider integration is a documented boundary and is never faked.
- No official cricket board, league or broadcaster logos or protected identities are used. All teams, crests and players are original placeholders.
- Single-user demo workspace by default; accounts and Postgres can be enabled behind the documented persistence/auth boundary.

## Brand Commitments

Product name: Cricket Motion Studio. Voice: precise, production-literate, never hype. The editor is the quiet instrument; the graphics are the performance. No protected cricket branding.

## Evidence on Hand

- Four original starter themes, generated from a shared data-driven renderer: Neon Strike, Royal Premier, Stadium Edge, T20 Arena.
- Fictional teams and players authored for demonstration (NOVA/TITANS, REGAL/CROWN, BLAZE/IRON, VIPERS/COMETS), clearly synthetic.
- No customer logos, sales figures or real broadcast footage exist; marketplace sales and reviews are seeded demo content and are labelled.

## Product Principles

1. One renderer, three surfaces: design, live output and exported package must resolve the same document.
2. Every visible pixel is an editable, named layer with a data contract.
3. Motion is authored, not decorative; each event has its own choreography.
4. Operate under pressure: no workflow should require a modal, a page reload or a hidden menu during a live match.
5. Packages are products: stable schema, validation, previews, version history and honest licensing.

## Accessibility & Inclusion

Keyboard-first editor controls and shortcuts, visible focus states, minimum 4.5:1 text contrast in application chrome, reduced-motion support for preview playback, and non-colour cues for striker/selection states.
