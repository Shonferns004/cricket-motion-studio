# Replay reconstruction report

**Status:** implemented and visually verified in a real browser.
**Reference inputs:** none supplied with this request; the written brief was used.
**Verification:** `scripts/qa-replay.ts` captured frames at 0.30 s, 0.90 s,
1.35 s, 2.70 s, 1.20 s (overlay), 0.50 s and 0.90 s (OUT), then ran the live
sequence and asserted all six cut-point events.

## Measured values

These are authored values in the theme document, not values inferred from a
screenshot, because no screenshot was available.

- Canvas: 1920 × 1080.
- Replay IN duration: 3.2 s. Coverage 0.95–2.45 s. Cut 1.40 s.
- Replay OUT duration: 2.6 s. Coverage 0.30–1.55 s. Cut 0.80 s.
- Overlay bar: 892 × 154 at (92, 792); event plate: 640 × 154 at (1010, 792).
- Silver plate: 1180 × 246 at (620, 414); orange edge: 30 × 246 at (592, 414).
- REPLAY type: 142 px, 800 weight, italic, 6 px tracking, plate ink.
- LIVE type: 116 px, 800 weight, italic, 8 px tracking, plate ink.
- Layer counts: 15 (IN), 19 (overlay), 12 (OUT); every layer has an ID and an
  editable animation track.

## Estimated values

- The exact teal / silver / orange hex values are theme-derived. The brief named
  the identity but supplied no image to sample. The recommended palette is in
  `instructions.md`.
- The light-sweep width, blur and opacity were tuned visually at 60 fps; they are
  artistic values, not sampled pixels.
- Easing curves are chosen for broadcast feel (`power4.out` entrances,
  `back.out(1.7)` icon pop, `power3.in` wipes), not measured from a reference GIF.
- The overlay's camera label (`CAM 05 · BEHIND THE STUMPS`) and timecode are
  sample content bound to the event/match data contract, not a reconstruction.

## Unsupported / deferred effects

- **Fill-colour keyframe interpolation.** The timeline samples transforms and
  opacity; gradient stop animation is authored as separate layers or a loop.
- **Polygon vertex morphing.** Clip paths are static per layer. The diagonal
  panels move and wipe; their vertices do not morph.
- **True 3D perspective / camera moves.** Skew and rotation are 2D.
- **GIF/MP4 frame extraction.** No animation reference was supplied, so no
  frame-by-frame motion was extracted. If a GIF/MP4 is added later, the
  `REPLAY_TIMINGS` and keyframes are the places to retime.
- **External video compositing.** The renderer does not create fake live or
  replay video layers. It emits cut-point events and stays transparent; the
  video switch is owned by OBS / the playout controller.

## What was checked

- Production build and `tsc --noEmit` pass.
- Replay IN, overlay and OUT render at the expected timestamps.
- The overlay is transparent outside its lower-third surfaces.
- The live sequence emits `cms:replay-in`, `cms:replay-switch`,
  `cms:replay-active`, `cms:replay-out`, `cms:live-switch`, `cms:live` in order.
- The previous graphic is restored after Replay OUT.
- The Broadcast Layers page reads the theme from the live API and shows the
  hierarchy, declaration, visibility matrix, storyboard and OBS tree.
- New replay graphics are added to existing themes by `withBuiltIns` on read,
  so old theme documents upgrade without losing edits.

## Honest limitation

This is not a pixel-perfect reconstruction of an uploaded reference, because no
reference image was present in the workspace. It is a complete, editable,
data-driven replay system that follows the supplied written brief and is
verified in a browser. Point the studio at a reference image and the same layer
model can be re-measured without changing the architecture.
