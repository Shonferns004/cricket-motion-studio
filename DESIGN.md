# Design

<!-- impeccable:design-schema 1 -->

## World

A broadcast studio in daylight: matte off-white instrument surfaces, fine machined hairlines, vermilion tally light, and dark live-preview glass. The application recedes so the cricket graphics can perform. The world is drawn from broadcast hardware — vision mixers, playout racks, tally lamps and timecode — not from generic SaaS dashboards. Chrome is light; every broadcast monitor, media card and preview stage stays dark so the artwork reads as on-air output.

## Color

- Ground: `#f1f3f7` page, `#f7f8fb` chrome, `#ffffff` panels, `#d9dfe7` hairline strong.
- Ink: `#141821` primary, `#5b6573` secondary, `#8a939e` tertiary.
- Tally vermilion: `#cf4324` — primary action, record/playhead, destructive emphasis. Used at small scale.
- Selection teal: `#0a7f9e` — canvas selection, focus, live data link.
- Live red `#c81d33`, success green `#0f7a52`.
- Broadcast graphics own saturated worlds per theme; application chrome stays restrained. Preview monitors keep a dark broadcast field and white overlay labels.

## Typography

- UI: Barlow 400/500/600, 11–15px, tight tracking on labels (−0.01em).
- Micro labels: 10px uppercase, 0.09em tracking, tertiary ink.
- Numerals: tabular, condensed where density matters.
- Brand wordmark: Barlow Condensed 600, 15px, 0.01em tracking.
- Broadcast theme faces: Chakra Petch (Neon Strike), Cinzel + Barlow Condensed (Royal Premier), Anton + Barlow Condensed (Stadium Edge), Orbitron + Sora (T20 Arena).
- No display serif clichés in application chrome.

## Space & Form

- 4px base rhythm. Panels meet at hairline seams; 6px radii on controls, 8px on surfaces, no nested card stacks.
- Editor: 56px icon rail, 52px top bar, 280px left dock, 312px inspector, 232px timeline.
- Dense information with deliberate breathing room; section headings sit closer to their content than the block above.
- Full borders and tints, never a one-sided accent bar.

## Motion

- Application motion is restrained: 160–240ms exponential ease-out for panels, 90ms hover tint, no bounce in chrome.
- Broadcast motion is authored by theme: angular wipes and counters (Neon), measured mask reveals and gold sweeps (Royal), hard slams and stutter cuts (Stadium), orbital light sweeps and particle bursts (Arena).
- Every event type has distinct choreography. Reduced-motion disables preview playback and event bursts without hiding content.

## Components

- Buttons: 30px compact / 36px standard, 6px radius, 1px border, vermilion solid primary.
- Inputs: 30px, white field, 1px hairline, teal focus ring.
- Tabs: text with underline tick, not pills.
- Timeline: ruler with timecode, 1px grid, diamond keyframes, vermilion playhead.
- Canvas: inset stage on an off-white work surface, light checker artboard, dark media previews, teal selection with 8 square handles and a rotation stem.
- Data-bound fields marked with a small teal link glyph.
- Image-to-theme workflow: numbered instrument steps, a dark reference/comparison monitor, swatch and layer tables, explicit confidence and inferred markers, and a real archive validation report. Never show a flattened screenshot as a completed reconstruction.
- Leaderboard: a deliberate dark data surface on the light shell — category tiles, red underline tabs, teal filter chips, rounded ranked cards, verified marks, fixed update footer. It is a data view, not a broadcast preview.
- Discover: a library of complete identities and individual templates. BCCI-inspired collections are explicitly labelled unofficial; every card carries a dark live preview, palette swatches and a real add/copy action.
- Charts/tables: hairline rows, tabular numerals, no zebra stripes.
