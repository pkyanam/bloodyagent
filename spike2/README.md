# pkg/ui spike (Blood 0.0.30)

Standalone window spike for moving the shell to `pkg/ui`: native unified-toolbar window,
resizable/collapsible sidebar with native `NSVisualEffectView` vibrancy, real whole-window
`NSGlassEffectView` via `Window.set_glass` (`UI2_WINDOW_GLASS=1` / `--window-glass`), 200-message
transcript, multiline `SharedDocument`/`View.editor` composer with IME, and details panel.

## Run

```sh
export PATH="$HOME/.blood/toolchains/v0.0.30:$PATH"
rm -rf /tmp/ui2home && mkdir -p /tmp/ui2home && cp spike2/sample/events.jsonl /tmp/ui2home/
BLOODYAGENT_HOME=/tmp/ui2home .build/ui2spike
```

Flags: `--light --dark --contrast --solid --no-details --collapsed --width N --height N
--page 1..6 --duration S --screenshot PATH --bench`. Env: `UI2_THEME=light|dark`,
`UI2_CONTRAST=1`, `UI2_SOLID=1`, `UI2_MOTION=reduced`, `UI2_WINDOW_GLASS=1`.
Keys: `Cmd-Ctrl-S` sidebar, `Cmd-I` details, `Cmd-Shift-T/C/R/M` theme/contrast/transparency/motion,
`Esc` back/close details. Sidebar drag 200–360 pt, drag past minimum collapses, double-click resets
to 248 pt; width/collapsed persisted to `$BLOODYAGENT_HOME/ui2-prefs.txt`.

Evidence screenshots: `.build/ui2/*.png` (`default.png`, `light-solid-contrast-page.png`,
`medium-overlay.png`, `narrow-rail-overlay.png`, `rail.png`). Metal screenshots do not include the
native backdrop (sidebar vibrancy / window glass), so a photo of the live window is needed to judge
those. Open time: openprobe median 178.8 ms (5 runs, 170–184 ms) vs today `.build/new/bloodyagent`
median 191.4 ms and `.build/base/bloodyagent` 183.2 ms. Idle: 0.0% CPU, RSS 101.0 MB vs
`.build/new` 99.2 MB / `.build/base` 94.6 MB. Binary: 1,821,125 B vs 1,101,000 B today
(1,001,624 B base): +720 KB (+65%). Scripted step-resize 720→1600→720: frame p50 10.9–12.8 ms,
p95 15.2–16.4 ms, max ≤17.7 ms; step CPU p50 0.58–0.74 ms; scroll (780), composer focus and draft
marker retained in all three phases. 3 `blood test` cases pass (layout/a11y 2055 nodes, 1433 a11y
nodes; shortcuts; IME commit; multiline Enter; Cmd-A/Cmd-C copy to clipboard; breakpoints; divider
drag/collapse/double-click; prefs round-trip).

## Limitations found in pkg/ui 0.0.30

- No macOS host hook for live system appearance, Reduce Transparency, Increase Contrast, or Reduce
  Motion. `CAP_REDUCE_MOTION` is reserved (bit 16) and not advertised; spike exposes manual
  flags/keys plus `Scene.prefer(.Reduced/.Instant)`.
- Static `View.text` is not selectable/copyable. Read-only fields are single-line and Scene excludes
  read-only from selection; only the composer editor supports select/copy (verified via clipboard).
- No secure text field (`NSSecureTextField`) in the macOS host; `platform_field` is not a secure
  field. Secret/approval forms would need new host support.
- No API to create app-defined native `NSMenu`s; the host provides standard App/Edit/View/Window
  menus and `ui.kit.menu` is in-window only.
- No hosted `WKWebView`/arbitrary native subview API on macOS (`ui.web` is a browser adapter).
  Mascot bitmaps do work (`Window.upload_image` + `View.image`).
- Floating glass pills/composer use the GPU `QUAD_GLASS` shader (`Style.glass/frost`), not
  `NSGlassEffectContainerView`: no grouping/merging or true backdrop lensing; whole-window
  `NSGlassEffectView` and sidebar `NSVisualEffectView` are real. Quality is good for a flat card,
  below AppKit Liquid Glass for multiple floating controls.
- Resize benchmark is scripted via host resize + `EV_RESIZE`, not a physical drag; no screen
  recording permission for automated live capture. At 720 pt the sidebar stays expanded by design
  (“below 720”), so rail auto-collapse is verified at 700 pt; min window width is 640×480.
- Sidebar/toolbar text overflow clipping relies on single-line fixed boxes; long titles need
  truncation helpers.

## Recommendation

**No-go for moving the window UI now on 0.0.30.** The spike proves the layout, scrolling, editor,
IME, sidebar vibrancy and response times are viable, but the missing system accessibility/appearance
hooks, selectable transcript text, secure fields, native menus and WKWebView embedding are hard
requirements for the real window. Re-evaluate when those host capabilities land.
