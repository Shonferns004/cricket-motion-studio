# Clip-Path Guide — make your own shapes

How CSS `clip-path` works, how the studio uses it, and how to design your own shapes.
**Practice tool:** open [`clip-path-playground.html`](clip-path-playground.html) in Chrome / Edge / Firefox / Safari — drag points, pick a shape, copy the value.

---

## 1. What a clip-path does

A clip-path **cuts a shape out of a layer**. The layer is still the same rectangle — same position, same size, same content — but only the area **inside** the shape is painted. Everything outside becomes transparent.

```css
clip-path: polygon(0 0, 100% 0, 90% 100%, 0 100%);
```

Picture a rectangle layer with a pair of scissors: the `polygon(...)` is the line the scissors follow. In the studio this lives on each layer as `style.clipPath` — the **Clip path** field in the right-hand panel of Design Studio.

Because the clip is applied to the layer itself, it affects **everything the layer draws** — its fill, gradient, border, shadow, and (for an image layer) the photo.

---

## 2. `polygon()` — the shape you will use 95% of the time

```text
clip-path: polygon( x1 y1, x2 y2, x3 y3, … );
```

| Rule | Meaning |
|---|---|
| **Two numbers per point** | `x` first (left → right), then `y` (top → bottom). Separated by a space. |
| **Origin is the layer's top-left** | `0 0` = top-left corner, `100% 100%` = bottom-right corner |
| **Points are separated by commas** | `polygon(0 0, 100% 0, 90% 100%, 0 100%)` |
| **Units** | `%` is relative to the **layer's own width / height**. `px` is absolute. `0` needs no unit. You can mix: `polygon(0 0, 100% 0, calc(100% - 40px) 100%, 0 100%)` |
| **At least 3 points** | 3 = triangle, 4 = quadrilateral, 6 = hexagon … |
| **The browser closes the shape** | You never repeat the first point at the end — the last point connects back to point 1 automatically |
| **Order matters** | Walk the outline in order (clockwise is the usual habit). Jumping across the shape makes a bow-tie. |
| **Points can be outside the box** | Negative values or values over 100% are allowed — they just cut more (or less) away |

```
        x →
   y ↓   0%                50%               100%
     0%  ●──────────────────────────────────●     ← top edge
         │                                  │
         │        the layer's own box       │
         │                                  │
   100%  ●──────────────────────────────────●     ← bottom edge
```

### 2.1 Cut a corner — replace one point with two

A rectangle needs 4 points. To **cut** the top-right corner, replace that one corner point with two points on the edges next to it:

```text
Rectangle (4 points)                Cut top-right corner (5 points)
polygon(                            polygon(
  0 0,       ← top-left               0 0,        ← top-left
  100% 0,    ← top-right              82% 0,      ← stop the top edge early
  100% 100%, ← bottom-right           100% 30%,   ← come down the right edge later
  0 100%     ← bottom-left            100% 100%,
)                                     0 100%
                                    )
```

The bigger the gap between `82%` and `100%` / `30%` and `0%`, the bigger the cut. That is the **Tag / cut label** shape in the playground.

### 2.2 Slant an edge — move the endpoints of that edge

A slanted side is just an edge whose two endpoints have different x values:

```text
polygon(0 0, 100% 0, 90% 100%, 0 100%)
        top-left  top-right  bottom-right shifted left 10%  bottom-left
```

The right edge now leans. The **Parallelogram / shard** shifts two points by the same amount so the slanted edges stay parallel:

```text
polygon(38% 0, 100% 0, 62% 100%, 0 100%)
```

### 2.3 Mirror a shape

- **Mirror left ↔ right:** swap every `x` for `100% − x` (e.g. `38% 0` → `62% 0`).
- **Mirror top ↔ bottom:** swap every `y` for `100% − y`.
- Or just drag points in the playground.

### 2.4 Self-intersecting shapes and holes (`evenodd`)

If the outline crosses itself — or you want a **hole** inside the shape — add the fill rule `evenodd` at the start:

```css
clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 50% 50%, 0 50%, 0 0, 50% 0);
```

That example cuts a square hole out of the top-left area: the first four points draw the full rectangle, and the remaining points trace a loop inside it — with `evenodd` the inside loop becomes a hole. (For a simple transparent cut-out, a second layer on top in the background colour is usually easier.)

---

## 3. Basic shapes (no points to drag)

The studio's **Clip path** field accepts every CSS basic shape too. These use measurements instead of a point list.

| Function | What it does | Example |
|---|---|---|
| `inset(top right bottom left round radius)` | Cuts in from each side by the given amounts; optional rounded corners | `inset(0 0 18% 0 round 6px)` — the Inspector's **Cut** button |
| `inset(10% round 24px)` | Same value on all four sides + rounded corners | rounded frame |
| `circle(radius at x y)` | Circle; `at` is the centre | `circle(48% at 50% 50%)` |
| `ellipse(rx ry at x y)` | Oval — horizontal radius, then vertical radius | `ellipse(46% 32% at 50% 50%)` |
| `path('M … L … Z')` | An SVG path (pixel coordinates) — most powerful, least visual | `path('M 0 0 L 600 0 L 540 200 L 0 200 Z')` — percentages are not allowed inside CSS `path()`; use px |

> `path()` support: Chrome / Edge 88+, Firefox 97+, Safari 13.1+. `polygon()` and `inset()` work everywhere.

Examples of basic shapes are in the playground at the end of the Shape library.

---

## 4. How the studio uses clip-path

### Where the field is

1. Open **Design Studio** and select a layer (e.g. a Rectangle panel, an Image, a Group).
2. In the right-hand Inspector, open the **Appearance** section and find **Clip path** (hint: `CSS polygon / inset`).
3. Type or paste the value — **without** the `clip-path:` prefix. For example: `polygon(0 0, 100% 0, 97.4% 100%, 0 100%)`.
4. Quick buttons under the field: **None**, **Slant** (`polygon(0 0,100% 0,90% 100%,0 100%)`), **Diamond** (`polygon(50% 0,100% 50%,50% 100%,0 50%)`), **Cut** (`inset(0 0 18% 0 round 6px)`).

The value is saved on the layer as `style.clipPath` in the theme document, so it is included in exports, ZIP packages and the standalone package renderer.

### Which layers honour it

| Layer type | Clip path works? | Notes |
|---|---|---|
| **Rectangle**, **Polygon**, **Ellipse**, **Circle**, **Line**, **Mask** | ✅ Yes | The shape is cut out of the layer's own box (its `w` × `h`). |
| **Image** | ✅ Yes | Great for crests and portraits — the photo is cropped to the shape. |
| **Group** | ✅ Yes | The clip is applied to the group's bounding box; every child inside is clipped together (e.g. a slanted ticker bar group). |
| **Triangle** | ❌ Its own shape only | A triangle layer always renders the built-in triangle `polygon(50% 0, 100% 100%, 0 100%)`; a custom Clip path on it is ignored. |
| **Text** | ❌ No | Text layers ignore `clipPath`. To put text on a shaped plate, draw a Rectangle (or Group) with the clip path underneath and place the text on top. |
| **Path / SVG** | ❌ No | Those are already drawn from vector data — edit their nodes instead. |

### What gets clipped (important!)

- **The whole layer is clipped** — fill, gradient, **border**, **shadow**, and for an image, the image itself. A diagonal edge therefore loses its border and its drop shadow along the cut.
- Need a border or glow that follows the cut shape? Put a second, slightly larger clipped shape *behind* the main one (same polygon, different colour) to create an outline; or use the inner **strokes** feature, which draws inset rings that survive the cut.
- Coordinates are **relative to the layer's own box**, never the 1920×1080 stage. A `polygon(…)` written for a 1290×282 panel looks completely different on a 300×300 square — this is why the playground has Width / Height sliders.
- `%` values stretch with the layer; `px` values stay fixed. A mix of both (e.g. `0 0, 100% 0, 100% 100%, 0 calc(100% - 48px)`) keeps one cut constant while the rest stretches.
- The clip moves, rotates, scales and animates **with** the layer (it is applied inside the layer's animated wrapper), so entrance animations and theme swaps keep working.
- A clip-path on an **invisible** or zero-size layer does nothing; dragging the layer's corner handles changes nothing about the clip coordinates — only its box size matters.

### Existing clip paths in the starter themes (for reference)

| Where | Value |
|---|---|
| Neon scoreboard panel | `polygon(0 0, 100% 0, 97.4% 100%, 0 100%)` |
| Orange shard (Neon scoreboard) | `polygon(38% 0, 100% 0, 62% 100%, 0 100%)` |
| Stadium home slab | `polygon(0 0, 100% 0, 92% 100%, 0 100%)` |
| Stadium away slab | `polygon(8% 0, 100% 0, 100% 100%, 0 100%)` |
| Burst ray | `polygon(40% 0, 60% 0, 100% 100%, 0 100%)` |
| Lower third plate | `polygon(0 0, 100% 0, 97% 100%, 0 100%)` |
| Replay overlay edge | `polygon(0 0, 97.2% 0, 100% 100%, 0 100%)` |
| Studio "Star" | `polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)` |
| Studio "Arrow" | `polygon(0 34%, 68% 34%, 68% 0, 100% 50%, 68% 100%, 68% 66%, 0 66%)` |
| Studio "Diamond" | `polygon(50% 0, 100% 50%, 50% 100%, 0 50%)` |
| Shapes → Polygon ("Pentagon") | `polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%)` |

---

## 5. Designing your own shape — a repeatable method

1. **Decide the layer first.** Draw a Rectangle the size you want the plate to be. The clip never makes a layer bigger; it only removes.
2. **List the corners clockwise**, starting top-left. For a plain panel that is `0 0, 100% 0, 100% 100%, 0 100%`.
3. **Apply one operation at a time** in the playground:
   - *Slant a side* → change the x or y of an endpoint (section 2.2).
   - *Cut a corner* → split one point into two (section 2.1).
   - *Notch* → move toward the middle instead of the edge (e.g. `92% 50%`, `8% 50%`); the ribbon and ticket shapes are built this way.
   - *Tail* → one point pushed far down, followed by a point back on the original edge (see Speech bubble).
4. **Test it on the real proportions.** Drag the W / H sliders to match your layer (e.g. 1290×282 for a scoreboard panel, 1920×150 for a scorebar). `%` shapes bend with the aspect ratio; if a shape must look the same on every size, use `px` coordinates.
5. **Check the edge cases**: with a border on (playground toggle), with the real fill, with the original box ghost turned on to confirm which corners you moved.
6. **Copy value for Studio** → paste into the layer's Clip path field.
7. **Put the text on a separate layer** on top — text layers ignore clip path, so you position the text normally inside the shape.

### Worked example — slanted broadcast panel

Target: the Neon scoreboard panel look — vertical left edge, right edge leaning inward at the bottom.

| Point | x | y | Why |
|---|---|---|---|
| 1 | `0` | `0` | top-left corner |
| 2 | `100%` | `0` | top-right corner stays at full width |
| 3 | `97.4%` | `100%` | bottom-right pulled in by 2.6% of the layer's width |
| 4 | `0` | `100%` | bottom-left corner |

```css
clip-path: polygon(0 0, 100% 0, 97.4% 100%, 0 100%);
```

On a 1290 px wide panel, 2.6% is about 34 px of lean at the bottom. Change `97.4%` to `92%` for a dramatic slant — and notice that the exact same value looks steep on a 300 px wide box and gentle on a 1290 px one: `%` is relative to the layer.

### Worked example — swallowtail ribbon

Want notches cut into both ends of a title bar? Start from the 4 corners and add a notch on the left and right edges:

```text
polygon(
  0 0,        ← top-left
  100% 0,     ← top-right
  92% 50%,    ← right edge notches inward at mid-height
  100% 100%,  ← bottom-right
  0 100%,     ← bottom-left
  8% 50%      ← left edge notches inward at mid-height
)
```

The notch point sits on the edge's side but **inside** the shape (92% instead of 100%). Moving it further in (e.g. 85%) makes a deeper swallowtail.

### Worked example — hexagon crest frame (on an image layer)

Select an Image layer (a team crest or player portrait), make its box roughly square, and set:

```css
clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
```

- Points 1–2 make the flat top (from 25% to 75%).
- Points 3 and 6 are the left / right tips at mid-height (100% 50% and 0 50%).
- Points 4–5 close the flat bottom.
- On a square box, a 25% offset gives even 45°-looking chamfers. On a non-square box the hexagon stretches horizontally — widen 25%/75% (e.g. 18%/82%) if you want it to look regular again.

If you are cutting a **whole team crest**, apply the same clip path to the crest's `Image` layer, not to a group that contains text — remember groups clip all their children, including text.

---

## 6. Shape library (copy-paste ready)

Every value below is in the playground — click a card to load and edit it.

| Shape | clip-path value | Typical use |
|---|---|---|
| Slanted panel | `polygon(0 0, 100% 0, 97.4% 100%, 0 100%)` | Scoreboard / lower-third panel, gentle right lean |
| Slanted panel (strong) | `polygon(0 0, 100% 0, 90% 100%, 0 100%)` | Inspector "Slant" preset, more aggressive |
| Parallelogram shard | `polygon(38% 0, 100% 0, 62% 100%, 0 100%)` | Accent strips, diagonal colour blocks |
| Chevron band | `polygon(0 0, 82% 0, 100% 50%, 82% 100%, 0 100%, 18% 50%)` | Ticker / ribbon bands with an arrow end |
| Block arrow | `polygon(0 34%, 68% 34%, 68% 0, 100% 50%, 68% 100%, 68% 66%, 0 66%)` | Directional "next" / "vs" markers |
| Hexagon badge (flat-top) | `polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)` | Crest / portrait frame (square image) |
| Hexagon (pointy-top) | `polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)` | Tall badges, milestone plates |
| Octagon (cut corners) | `polygon(30% 0, 70% 0, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0 70%, 0 30%)` | Timer / stopwatch style plates |
| Chamfered sci-fi panel | `polygon(0 0, 85% 0, 100% 25%, 100% 100%, 15% 100%, 0 75%)` | Stat cards, futuristic info panels |
| Tag / cut label | `polygon(0 0, 82% 0, 100% 30%, 100% 100%, 0 100%)` | Player tags, achievement chips |
| Diamond | `polygon(50% 0, 100% 50%, 50% 100%, 0 50%)` | Inspector "Diamond" preset (square = true diamond) |
| 5-point star | `polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)` | Star ratings / "star player" badges |
| Ribbon banner (swallowtail) | `polygon(0 0, 100% 0, 92% 50%, 100% 100%, 0 100%, 8% 50%)` | Title ribbons, "PLAYER OF THE MATCH" |
| Ticket stub | `polygon(0 0, 100% 0, 100% 36%, 94% 50%, 100% 64%, 100% 100%, 0 100%, 0 64%, 6% 50%, 0 36%)` | Ticket / stats cards |
| Speech bubble | `polygon(0 0, 100% 0, 100% 78%, 42% 78%, 26% 100%, 28% 78%, 0 78%)` | Commentary / quote chips |
| Shield badge | `polygon(0 0, 100% 0, 100% 58%, 50% 100%, 0 58%)` | Winner / team badges |
| Trapezoid podium | `polygon(12% 0, 88% 0, 100% 100%, 0 100%)` | Stats podiums, pedestals |
| Angled top panel | `polygon(0 12%, 100% 0, 100% 100%, 0 100%)` | Panels with a rising top edge |
| Lightning bolt | `polygon(38% 0, 82% 0, 58% 38%, 88% 38%, 28% 100%, 42% 56%, 12% 56%)` | "Power" / strike graphics |
| Triangle | `polygon(50% 0, 100% 100%, 0 100%)` | Same as the Triangle layer type |
| Cut from bottom (inset) | `inset(0 0 18% 0 round 6px)` | Inspector "Cut" preset, trimmed panel with a gap |
| Rounded frame (inset) | `inset(10% round 24px)` | Inset + rounded corners in one line |
| Circle | `circle(48% at 50% 50%)` | Round portraits / pips |
| Ellipse | `ellipse(46% 32% at 50% 50%)` | Oval badges, name plates |

---

## 7. Gotchas & troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Nothing happens after adding the value | Layer is a **Text**, **Triangle**, **Path/SVG** type | Put the shape on a Rectangle / Group / Image layer; text on top as its own layer |
| Shape looks lopsided or stretched | `%` coordinates follow the layer's width and height | Adjust percentages for that layer's aspect ratio, or use `px` |
| Border disappears on the cut edges | Outer border is part of the clipped layer | Draw a slightly larger clipped shape behind as the outline, or use inner strokes |
| Drop shadow is cut off at the diagonal | Box-shadow is clipped with the layer | Put a shadowed rounded rectangle behind the clipped layer |
| The shape flips into a bow-tie | Points are out of order / crossing | Walk the points clockwise around the outline |
| Nothing renders at all | Invalid value — wrong brackets, missing `%`, a point with only one number | Check the error message in the playground; CSS silently ignores invalid clip paths |
| The shape moved when I animated the layer | Expected — the clip is attached to the layer | Design coordinates for the layer's resting box |
| Holes don't appear | Missing fill rule | Start the polygon with `polygon(evenodd, …)` |
| Works in Studio preview but not on an older OBS browser | Very old Chromium (< 55) or `path()` on Firefox < 97 | Prefer `polygon()` / `inset()`; update the CEF/OBS browser |

---

## 8. Practice exercises

Try each one in the playground **before** looking at the answer.

1. **Right-leaning tag.** Start from a rectangle and cut only the bottom-right corner so the right edge leans out at the bottom by about 8% of the width. *(Hint: move bottom-right from `100% 100%` to `92% 100%`, then bring the right edge back down from `100% 78%`.)*
2. **Left-pointing chevron.** Make a band that points left instead of right. *(Hint: mirror the Chevron band.)*
3. **Mail-ticket.** Build a card with a V-notch in the **top edge** in the middle. *(Hint: replace the top edge with three points: top-left → middle top dipped down → top-right.)*
4. **Corner-cut group.** Make a `1920 × 150` scorebar plate with the bottom-right corner cut diagonally by 60 px on each side. *(Hint: horizontally 60 / 1920 ≈ 3.1% → the bottom-right point becomes `96.9% 100%`; vertically 60 / 150 = 40% → the right edge starts coming down at `100% 60%`.)*
5. **Photo hexagon.** Put the "Photo (image)" fill on a 300 × 300 box and apply the hexagon. Then try the pointy-top hexagon and compare.

<details>
<summary>Answers</summary>

1. `polygon(0 0, 100% 0, 100% 78%, 92% 100%, 0 100%)`
2. `polygon(100% 0, 18% 0, 0 50%, 18% 100%, 100% 100%, 82% 50%)`
3. `polygon(0 0, 42% 0, 50% 12%, 58% 0, 100% 0, 100% 100%, 0 100%)`
4. `polygon(0 0, 100% 0, 100% 60%, 96.9% 100%, 0 100%)`
5. `polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)` and `polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)`

</details>

---

## 9. Cheat sheet

```text
polygon(x y, x y, …)        point list — drag/edit in the playground
  %  → relative to the layer's own width / height
  px → absolute; 0 needs no unit
  3 points minimum · browser closes the shape · points may be negative / >100%

cut a corner      → replace 1 point with 2 points on the neighbouring edges
slant an edge     → move one endpoint's x or y
notch             → move a midpoint inward instead of to the edge
mirror            → x → 100% − x   (left/right),  y → 100% − y   (top/bottom)
hole              → polygon(evenodd, …)

basic shapes      inset(top right bottom left round r)
                  circle(r at x y)
                  ellipse(rx ry at x y)
                  path('M … L … Z')        (px inside path)

Studio            Design Studio → select layer → Clip path field → paste value
                  works on Rectangle / Polygon / Ellipse / Circle / Line /
                  Mask / Image / Group
                  ignored by Text, Triangle, Path/SVG layers
                  border + shadow are clipped too
```

**Next:** open [`clip-path-playground.html`](clip-path-playground.html), load a shape, drag a few points, and copy the result into your theme's next panel.
