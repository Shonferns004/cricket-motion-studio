# Replay reference and coordinate specification

This folder documents the replay stinger that is generated into every theme by
`src/domain/replay.ts`. It is the editable source of truth; the exported package
contains the same layer data under `graphics/replay-in/`, `graphics/replay-overlay/`
and `graphics/replay-out/`.

No reference PNG/GIF was supplied with the request that produced this build, so
the design is a reconstruction from the written brief (teal diagonal panels,
silver title plate, orange replay icon, charcoal field, controlled light sweep).
Colours are sampled from the **active theme palette** at build time. To reproduce
the exact teal-green / silver-white / charcoal / orange identity, set the theme
palette to:

| Token | Value | Role |
|---|---|---|
| `bg` | `#0d1414` | charcoal field |
| `bgAlt` | `#132322` | charcoal / teal field |
| `ink` | `#eef2f1` | silver-white type |
| `muted` | `#8fa5a0` | secondary type |
| `accent` | `#0f8f7a` | teal-green panels |
| `accent2` | `#ff7a1a` | orange replay icon and cut edge |

## 1. Canvas and coordinate system

- Design resolution: **1920 × 1080**, origin top-left.
- Every layer stores absolute `x`, `y`, `w`, `h` in design pixels.
- Rotation, skew and scale are applied around the layer anchor (default centre).
- Transition layers may start off-canvas; their **resting** position is the
  coordinate recorded below.
- The renderer scales the whole 1920 × 1080 stage proportionally for OBS; no
  layer is authored in a responsive unit.

## 2. Layer tree and resting coordinates

### Replay IN (`replay-in`, 3.2 s, one-shot)

| Layer | Type | x | y | w | h | Notes |
|---|---|---:|---:|---:|---:|---|
| Coverage base | rect | 0 | 0 | 1920 | 1080 | Charcoal gradient; full-frame cover |
| Accent glow | rect | 0 | 0 | 1920 | 1080 | Radial theme-accent wash |
| Teal field | rect | -80 | 0 | 1320 | 1080 | Clip `0 0, 74% 0, 52% 100%, 0 100%` |
| Teal field deep | rect | 600 | 0 | 900 | 1080 | Clip `18% 0, 100% 0, 82% 100%, 0 100%` |
| Orange plate edge | rect | 592 | 414 | 30 | 246 | Clip `38% 0, 100% 0, 62% 100%, 0 100%` |
| Silver plate | rect | 620 | 414 | 1180 | 246 | Clip `2.2% 0, 100% 0, 97.8% 100%, 0 100%` |
| Corner top | path | 92 | 92 | 190 | 190 | Teal bracket |
| Corner bottom | path | 1638 | 798 | 190 | 190 | Rotated 180° |
| Kicker | text | 700 | 360 | 980 | 32 | `MATCH REPLAY · {match.tournament}` |
| REPLAY title | text | 690 | 434 | 860 | 196 | 142px, 800 italic |
| Subline | text | 700 | 696 | 900 | 28 | `WATCH THE MOMENT AGAIN` |
| Matchup | text | 700 | 736 | 900 | 30 | `{home.short} · {away.short} · {match.format}` |
| Light sweep | rect | 540 | 424 | 170 | 226 | Blur 6, screen blend, clipped |
| Play disc | circle | 1592 | 470 | 132 | 132 | Orange, glow |
| Play glyph | triangle | 1639 | 507 | 37 | 58 | Rotated 90°, plate ink |

### Replay overlay (`replay-overlay`, persistent)

| Layer | Type | x | y | w | h |
|---|---|---:|---:|---:|---:|
| Label bar | rect | 92 | 792 | 892 | 154 |
| Teal edge | rect | 92 | 792 | 10 | 154 |
| Play disc | circle | 132 | 832 | 74 | 74 |
| Play glyph | triangle | 161 | 852 | 22 | 34 |
| REPLAY | text | 236 | 816 | 360 | 54 |
| Speed | text | 238 | 872 | 420 | 26 |
| Camera chip | rect | 620 | 818 | 330 | 44 |
| Camera angle | text | 640 | 828 | 300 | 24 |
| Progress track | rect | 238 | 912 | 690 | 4 |
| Progress fill | rect | 238 | 912 | 404 | 4 |
| Progress dot | circle | 630 | 904 | 20 | 20 |
| Timecode | text | 238 | 924 | 300 | 20 |
| Event plate | rect | 1010 | 792 | 640 | 154 |
| Event kicker | text | 1048 | 810 | 580 | 22 |
| Player | text | 1046 | 836 | 580 | 54 |
| Event detail | text | 1048 | 892 | 580 | 26 |
| Team crest | image | 1710 | 88 | 120 | 120 |
| Tournament | text | 1370 | 86 | 320 | 26 |
| Sponsor | text | 1370 | 1004 | 450 | 22 |

Everything outside these layers is transparent, so the replay footage shows
through. The label bar, event plate and crest are the only opaque surfaces.

### Replay OUT (`replay-out`, 2.6 s, one-shot)

Same structure as Replay IN, reversed in direction, with a silver **LIVE** plate,
an orange live dot and `BACK TO LIVE` / `RETURNING TO THE MATCH CENTRE` copy.

| Layer | Type | x | y | w | h |
|---|---|---:|---:|---:|---:|
| Coverage base | rect | 0 | 0 | 1920 | 1080 |
| Teal field | rect | 1500 | 0 | 1320 | 1080 |
| Teal field deep | rect | 300 | 0 | 900 | 1080 |
| Orange plate edge | rect | 572 | 414 | 30 | 246 |
| Silver plate | rect | 600 | 414 | 1180 | 246 |
| Live dot | circle | 700 | 466 | 22 | 22 |
| Kicker | text | 744 | 452 | 800 | 30 |
| LIVE title | text | 690 | 496 | 860 | 140 |
| Subline | text | 700 | 700 | 900 | 28 |

## 3. Timeline and easing

Replay IN:

| Time | Beat | Easing |
|---:|---|---|
| 0.00 | Base fades in; teal fields enter from both edges | `power2.out` / `power4.out` |
| 0.55 | Silver plate slides in from the right | `power4.out` |
| 0.95 | Full coverage reached | — |
| 1.05 | REPLAY type settles, orange icon pops | `power4.out` / `back.out(1.7)` |
| 1.05–1.60 | Light sweep crosses the plate | `power2.out` → `power2.in` |
| 2.34–3.18 | Panels and plate wipe right; replay reveals | `power3.in` |

Replay OUT:

| Time | Beat | Easing |
|---:|---|---|
| 0.00 | Base fades in; return fields enter from the right | `power4.out` |
| 0.30 | Full coverage reached | — |
| 0.78 | Silver plate and LIVE type settle | `power4.out` |
| 0.86–1.40 | Light sweep crosses the plate | `power2.out` → `power2.in` |
| 1.36–2.50 | Panels and plate wipe left; live reveals | `power3.in` |

The animation engine samples `x`, `y`, `w`, `h`, `rotation`, `scale`, `scaleX`,
`scaleY`, `skewX`, `skewY`, `opacity` and `blur` per keyframe. Gradients and
fill-colour keyframes are not interpolated in this build (see the report).

## 4. Video cut contract

Coverage windows are stored on the graphic:

```json
{
  "coverage": { "start": 0.95, "end": 2.45, "switchAt": 1.4, "source": "replay" }
}
```

- Replay IN: full coverage `0.95–2.45 s`, cut at `1.40 s`.
- Replay OUT: full coverage `0.30–1.55 s`, cut at `0.80 s`.

The output controller holds the frame for an acknowledgement or a 2500 ms
timeout, then switches the external video source. The cut point is editable in
the Broadcast Layers page and in `REPLAY_TIMINGS` (`src/domain/replay.ts`).

## 5. Generated artefacts

In the running studio the reconstructed layers live in the theme document:

```text
theme.graphics[]  key = replay-in | replay-overlay | replay-out
  elements[]      editable x/y/w/h, paint, strokes, typography, clip paths
  animations[]    one track per layer, editable keyframes and easing
  coverage        the cut contract above
  group           TRANSITION | REPLAY
```

When a theme is exported, `src/lib/packageIO.ts` writes the same data to
`graphics/replay-in/replay-in.json` and the rest, plus a standalone renderer.
That is deliberately the existing package schema, not a second layer format.
The user-facing files (`layers.json`, `coordinates.json`, `animations.json`,
`components.json`) can be derived from the theme document at any time; the studio
uses the theme document so design truth and on-air truth stay identical.

## 6. Editing

- **Design Studio:** open a replay graphic, drag layers, edit coordinates,
  typography, gradients, clip paths, keyframes and easing.
- **Animation Studio:** scrub, retime, add/remove keyframes, change easing.
- **Broadcast Layers (`/broadcast`):** inspect hierarchy, visibility, conflicts,
  coverage window, cut point, storyboard and OBS tree.
- **Match Control:** cue Replay IN, Overlay and Replay OUT; the output controller
  advances the sequence and emits the cut events.
