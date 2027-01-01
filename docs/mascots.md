# Mascots — Glassware living drops

A window-free, deterministic mascot generator for bloodyagent. The chosen direction is **A · Glassware**: living liquid drops with machined metal caps, a single key light and a small lamp that only lights when a person is needed. Direction **B · Instrument** (oiled metal, machined cradle) and **C · Screenplate** (flat body, halftone screen) are kept as separate switches over the same shapes, eyes, caps, seeds and codes.

![Showcase](mascots/showcase.png)

## Catalogue

| Part | Count | Values |
| --- | --- | --- |
| Body | 8 | Classic, Slim, Leaning, Twin, Puddle, Neck, Heavy, Comma |
| Liquid colour | 10 | Crimson, Amber, Moss, Emerald, Petrol, Cobalt, Violet, Glacier, Copper, Slate |
| Eyes | 6 | Dew, Pools, Pebbles, Almonds, Lids (five pairs), Lens (single lens) |
| Cap / detail | 8 | Dome, Antenna, Crown, Loop, Valve, Funnel, Stack, Halo |
| Finish | 4 | Steel, Titanium, Brass, Gunmetal |

That is **8 × 10 × 6 × 8 × 4 = 15,360** possible looks. Every look uses the same 1000 × 1000 design square and base line. There are no outlines: form comes from graded liquid, soft edge shade, inner thickness and transmitted rim light. Eyes are round or lens-like; there are no mouths, noses, letters, symbols, X eyes or lightning bolts. Amber/brass aside, warm red is reserved for Atlas's crimson liquid, the cap lamp (off in idle/working/done/asleep, lit while waiting for a person, dim ember on error) and the waiting ring outside the silhouette.

Seed `0` is always the brand drop (Atlas): body 0, colour 0, eyes 0, detail 0, finish 0. Seeds 1–48 all produce different looks. The deterministic hash is a splitmix64-style chain with per-feature salts; it never depends on name, style or renderer.

## Look codes

`1-XXXXX` pins any subset of the five slots, with `*` leaving a slot to the seed and the empty string (or `auto`) resetting all pins:

```text
1-492*1   body=4 Puddle · colour=9 Slate · eyes=2 Pebbles · detail=auto · finish=1 Titanium
```

The alphabet is `0123456789abcdefghjkmnpqrstvwxyz` (lowercase, no look-alike letters). Out-of-range slot values are rejected by `parse_code`. `set_pin` wraps a value inside its slot and canonicalises storage. `resolve(seed, pins)` and `look_for(seed, code)` produce a `Look`.

Workspace assignment (`assign(base, used)`) avoids repeating an existing body while fewer than 8 bodies are used, then never repeats a complete look; a body move is written back as a body pin so replay is stable. `thumbnail_look(part, index)` starts from a calm Cobalt Classic and changes only the requested picker part.

## States and phases

States come from journal/app state, not decoration:

| State | Colours / pose | Poses | Frame | Loop |
| --- | --- | --- | --- | --- |
| Idle | lamp off, forward eyes, rare blink | 4 (open, closing half, closed, opening half) | 70 ms | hold 0; play 1, 2, 3, 1 during a blink |
| Working | eyes look down, liquid swirl | 8 | 140 ms | yes |
| Waiting for you | stands up and leans forward, eyes on the person; red cap lamp; pulsing ring outside the silhouette | 8 | 150 ms | yes |
| Done | settle bounce, then lower lids lift | 8 one-shot | 110 ms | no |
| Error | droops and leans, eyes tip down, dim lamp ember | 8 | 420 ms | yes |
| Asleep | closed lids, level meniscus, slow breath | 8 | 380 ms | yes |

The waiting ring is drawn after the figure and stays outside the silhouette. A waiting pose is additionally scaled around the baseline only as much as needed so the figure, ring stroke and ring glow stay inside the canvas. `fit_wait_pose` never moves the ring across the silhouette.

At ≤ 24 pt (`lod 0`) the drawing reduces to the body, two larger/lower eyes and a simplified cap; at ≤ 44 pt (`lod 1`) it still simplifies shading; `lod 2` is full shading and `lod 3` adds fine bubbles. Eye size gets a small-size boost (1.46× at ≤ 24 pt, 1.25× at ≤ 34 pt, 1.08× at ≤ 48 pt) plus the resting lower offset so small icons still read. Ivy's antenna ball is polished metal and sits inside the design frame; Atlas and Wren use friendly resting lids.

## One style switch

All style-dependent decisions live in `mascot/style.blood` as `StyleDef`: metal palettes, stop pattern (`stops_kind`), liquid contrast/bloom/glow/edge/rim/spec/caustic/inner edge, shadow strengths, cradle (`cradle`, `cradle_min_points`), screen (`screen`, `screen_min_points`, pitch/alphas), `flat_body`, `body_arc` and `lamp_glow`. Geometry code reads only those fields; seeds, look codes, bodies, eye characters and caps never take a style argument. Tests assert optional parts stay off below thresholds and that shape op counts match at 32 pt across all three styles.

| Style | CLI value | Look | Extra geometry |
| --- | --- | --- | --- |
| A · Glassware | `a` (default) | polished turned metal, glassy gradients, clean highlights | none |
| B · Instrument | `b` | oiled, harder metal bands, deeper body contrast | cradle around the drop from 48 pt; inner liquid tide arc |
| C · Screenplate | `c` | flat body, lighter bloom, cleaner highlights | diamond halftone screen on body and cap from 128 pt |

At sizes below the thresholds only materials/contrast change; above them B and C add their optional parts on top of identical shapes.

![Styles](mascots/styles.png)

## Rendering architecture

```text
seed / code ──► Look ──► mascot.scene(...) ──► Scene { ops, pose }
                                               ├──► mascot.svg(...)         static SVG
                                               └──► mascot_cg.rasterize(...) RGBA bitmap
```

- `mascot/display.blood` — colour/stop/path/op/pose/display-list types and path helpers. All coordinates are in a 1000 × 1000 square, y down, origin top-left.
- `mascot/geometry.blood` — 8 body paths, liquid colour sets, specular paths and body metrics/cap anchors.
- `mascot/draw.blood` and `mascot/draw_caps.blood` — scene builder: pose and eye animation, liquid shading, eyes/lids, caps, lamps, waiting ring, B cradle, C halftone.
- `mascot/style.blood` — the single style switch.
- `mascot/svg.blood` — static SVG exporter for the same display list (gradients, clips, pose transform, `mix-blend-mode: screen` for glows).
- `mascot_cg/` — native CoreGraphics/ImageIO renderer, cache, PNG writer and CLI. It uses only macOS system frameworks (`CoreGraphics`, `CoreFoundation`, `ImageIO`), no AppKit/UIKit, no window and no main-thread requirement.

The display list emits fills and strokes with flat, linear or radial paints plus clip push/pop. Both backends consume the same ops, so a scene is not duplicated per output.

### Native API

```blood
// Pure display list (no services): look, state, phase, points, appearance (0 light / 1 dark), style
let sc = mascot.scene(look, mascot.S_WAITING, 2u64, 256.0, 0u64, mascot.STYLE_A)
let svg = mascot.svg(look, mascot.S_WAITING, 256.0, 1.0, 0u64, 2u64, mascot.STYLE_A)
```

```blood
// mascot_cg needs { mascot_cg.CG }; CG is shareable for worker tasks
let bmp = mascot_cg.render_look(look, state, size, scale, appearance, phase, style)
let bmp2 = mascot_cg.render_seed(seed, code, state, size, scale, appearance, phase, style)
let png = mascot_cg.encode_png(mascot_cg.bitmap_clone(bmp))
```

`size` is points (e.g. 20, 32, 64, 256, 1024) and `scale` is 1 or 2; pixel dimensions are `round(size × scale)`, clamped ≥ 1. Bitmaps are RGBA8 premultiplied sRGB, row-major, top-left origin, with alpha. Rendering is pure in the inputs and deterministic for a given platform/runtime; it draws into a headless `CGBitmapContext` and never touches a window or the main thread.

### Cache and playback

`mascot_cg.Cache` is a bounded FIFO keyed by every input: `body, color, eyes, detail, finish, state, phase, style, size_milli, scale_milli, appearance`. `Cache.ensure` renders only on a miss; `Cache.render` returns a freshly cloned bitmap (mutating the returned pixels cannot corrupt the cache) and tracks hits/misses; eviction happens before insertion when the byte limit would be exceeded. A `Cache` is a plain value: use one per render thread or protect it with `std.sync.Mutex`. Part-picker thumbnails go through `thumbnail()` / `cache_thumbnail()` which call the same `render_look` with `mascot.thumbnail_look(part, index)`.

Playback only swaps cached frames. Pre-render the phases for the current look at the target size; idle holds phase 0 and plays `1, 2, 3, 1` for a blink, looping states cycle all 8, done plays all 8 once and holds. Stop playback when hidden/minimised, in the background, or when Reduce Motion is on.

![States light](mascots/states-light.png)

![Sizes](mascots/sizes-2x.png)

## CLI

```sh
# Root CLI: description card or static SVG
bloody agent mascot ivy
bloody agent mascot ivy --svg --size 256 --state waiting --phase 2 \
  --theme dark --style a > ivy-waiting.svg
bloody agent mascot ivy --svg --look 1-492*1 --state working > ivy-pinned.svg

# Native renderer CLI (built with: blood build mascot_draw.main -o .build/ui/bin/mascot_draw)
.build/ui/bin/mascot_draw render --out icon.png --seed 0 --state idle --size 256 --scale 2 --theme light --style a
.build/ui/bin/mascot_draw render --out pinned.png --look 0,0,0,3,2 --state waiting --size 128 --scale 2 --phase 2 --style b
.build/ui/bin/mascot_draw atlas --out .build/ui/mascots/atlas-1024.png
.build/ui/bin/mascot_draw assets --out .build/ui/assets   # 48 seeds, showcase sizes/states/phases, pickers, atlas
.build/ui/bin/mascot_draw bench
```

`bloody agent mascot` flags: `--svg`, `--size N`, `--state idle|working|waiting|done|error|asleep`, `--phase N`, `--theme light|dark`, `--style a|b|c`, `--look CODE`. The CLI wraps phases modulo the state's count.

## Part-picker thumbnails

All five pickers render 64 pt @ 2× idle thumbnails through the same function; `thumbnail_look` keeps a Cobalt Classic base so only the chosen slot changes. The renderer does not depend on `ui/` or `pkg/ui`, so the UI2 app (separate worktree) can import the generator/native package without the old AppKit editor. The old AppKit mascot window/editor from commit `6e66159` was reverted in `ui/`; this change only adds the independent packages and CLI support.

![Part pickers](mascots/thumbs.png)

## Verification and metrics

Run checks with `BLOOD_JOBS=2`:

```sh
BLOOD_JOBS=2 blood check
BLOOD_JOBS=2 blood test mascot      # pure codes, seeds, styles, bounds, ring, phases, goldens
BLOOD_JOBS=2 blood test mascot_cg   # raster pixels/alpha, PNG, cache, thumbnails, worker tasks
```

The pure suite covers 15,360-look catalogue counts; code parse/round-trip and rejection; seed-0 Atlas and pinned parts; 48 distinct seeds; workspace assignment; style switching; 4/8 phase behaviour; a broad scene-bounds check over every body × cap × state × phase × style at 20/32/64/256 pt; waiting-ring separation (sampled curves and clip-aware bounds, silhouette inside the ring's inner edge); golden seed looks and FNV-1a SVG digests across states, sizes, themes and styles. The native suite checks premultiplied RGBA, alpha corners, size rounding, deterministic pixels, distinct phases/styles/themes, PNG signature/IHDR determinism, cache hits/misses/eviction/clone isolation, thumbnail parity, and rendering plus PNG encoding via `std.tasks` workers with `provide { mascot_cg.CG, std.tasks.PoolTasks }`.

Measured with `mascot_draw bench` on the development Mac (Apple Silicon, Blood 0.0.28; saved in `docs/mascots/perf.txt`):

- 20 pt @2×: 91 µs/render · 6.4 KB raw; 64 pt @2×: 387 µs · 64 KB; 256 pt @2×: 2604 µs · 1 MiB raw bitmap.
- Display-list build (256 pt waiting, no drawing): 5 µs.
- 128 pt @2× idle: A 845 µs, B 1063 µs, C 4273 µs (halftone dots dominate).
- PNG encode 512 × 512 RGBA: 3.6 ms; atlas 256 pt @2× PNG 148 KB.
- Cache: first fill of 48 seeds at 64 pt @2× 350 µs each; cached render including bitmap copy 1 µs.
- Whole bench run: 0.50 s wall, 17.8 MB maximum RSS.

![Colour vision](mascots/colorblind.png)

## Deliverables and files

- `mascot/` — pure generator and SVG exporter; `mascot/mascot_tests.blood`.
- `mascot_cg/` — native renderer, cache, PNG, CLI and tests; package `mascot_cg`.
- `docs/mascots/` — final sheets: `showcase.png`, `seeds-48.png`, `sizes-1x.png`, `sizes-2x.png`, `states-light.png`, `states-dark.png`, `styles.png`, `thumbs.png`, `colorblind.png`, `atlas-1024.png` (1024 × 1024 RGBA transparent), `perf.txt`, `perf-memory.txt`, and `critique.md` (three review rounds).
- Identical generated copies and build intermediates live under `.build/ui/mascots/` and `.build/ui/assets/` (git-ignored).
- `docs/teammates.md` and `README.md` updated for the renderer/CLI and style flags.

Design study credits: seven MIT-licensed avatar projects informed patterns only; no code, data or artwork was ported. Full notices are in [THIRD-PARTY.md](../THIRD-PARTY.md). The native renderer links only macOS system frameworks (CoreGraphics, CoreFoundation, ImageIO); it bundles no third-party code.

## Known limits

- `mascot_cg` is macOS-only by design (CoreGraphics/ImageIO); the pure `mascot` generator and SVG exporter are portable.
- C halftone is intentionally restricted to ≥ 128 pt and costs roughly 5× a Glassware render at 128 pt @2×; B's cradle starts at 48 pt. Small sizes keep the reduced drawing.
- `Cache` is not internally synchronised: share by using one cache per worker thread or external locking.
- The SVG exporter emits `mix-blend-mode: screen`; viewers that ignore it will render glows slightly differently from the native PNG. The native bitmap is the reference output.
- Colour-vision verification uses Machado et al. 2009 severity-1.0 matrices in the sheet, not a user study. Contrast still relies on silhouette/cap/lightness first.
- The waiting fit can scale a tall body down slightly (currently bounded to 0.85–1.045) so ring and glow stay inside the canvas; this is most visible on Comma/Heavy at the smallest preview size.
- UI2 integration is left to the UI2 worktree; old AppKit UI changes were reverted here.
