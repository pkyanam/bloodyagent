# bloodyagent.com — static marketing site

A dependency-free marketing site for **bloodyagent**: static HTML, CSS, vanilla JavaScript, self-hosted fonts, two native panel captures, an original silent loop, and no runtime third-party requests.

## Preview locally

Open `index.html` directly in a browser. Everything except HTTP-only details works from `file://`:

- `<a href="/bloodyagent-source.zip">` links are rewritten to `./bloodyagent-source.zip` by `app.js` when the page is on `file://`, so keep the archive beside `index.html` for local download testing.
- The loop autoplays muted when `prefers-reduced-motion` is not set. Otherwise it stays on its poster until the play button is pressed.
- No server, package install or build step is required.

The source archive supplied at deploy time is `/bloodyagent-source.zip` in the site root. This page is written for `https://bloodyagent.com/` at the domain root.

## Files

| Path | Purpose |
| --- | --- |
| `index.html` | All marketing copy and semantic structure |
| `styles.css` | Visual system, layout, paper insert, responsive rules |
| `app.js` | Loop player, confirmation-gate demo, provider tabs, protocol selector, copy buttons, mobile nav, active section nav |
| `LICENSE` | MIT license (mirrors the repository root) |
| `THIRD-PARTY.md` | Fonts, models, tools, attribution and paper reference |
| `site.webmanifest` | Small web app manifest for icons |
| `assets/` | Icon, OG card, native panel captures, font subsets and loop media |
| `assets/licenses/` | SIL OFL 1.1 texts for the four font families |
| `demo/film.html` | Deterministic source for the silent loop, with a tiny local player |
| `demo/fonts/` | Static TTFs used only by the loop source |

## The loop

The 9-second, 960 × 600, 30 fps loop is authored as a frame-deterministic Canvas 2D film in `demo/film.html`. Three chapters and an end card:

1. **say it.** — local speech becomes “open Safari”.
2. **one breath, two steps.** — a final utterance queues two explicit local steps.
3. **and then it asks.** — `press return` waits on a review card and is approved once.
4. **say it. watch it happen.** — end card that fades back to the dark opening for a clean loop.

Media shipped on the page: `bloodyagent-loop.mp4` (H.264, 360 KB, first source), `bloodyagent-loop.webm` (VP9, 321 KB), poster WebP (17 KB) and a small poster variant. Keep these together when deploying. There is no audio track.

To regenerate after editing `demo/film.html`, capture frames 0–269 from the canvas (any headless-browser runner), then encode with ffmpeg. The helper used during authoring is not shipped; the essential commands are:

```sh
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libx264 -pix_fmt yuv420p \
  -profile:v high -preset slow -crf 22 -movflags +faststart -an assets/bloodyagent-loop.mp4
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p \
  -crf 37 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 -an assets/bloodyagent-loop.webm
cwebp -q 82 -m 6 -metadata none frames/f0050.png -o assets/bloodyagent-loop-poster.webp
```

### Bloodshot QA

Bloodshot 0.1.1 was used as the QA and contact-sheet tool for the original loop frames:

```sh
bloodshot qa --frames frames --fps 30 --flicker --seam --json
bloodshot sheet --in frames --count 12 --cols 4 --tile-w 480 --labels --gap 8 --out contact-sheet.png
```

Recorded result for the shipped loop (270 frames): `passed: true`; WCAG 2.3.1 flash window 320 × 200; peak general flashes per second 2; peak red flashes per second 2; 0 flash violations / 0 warnings; no frozen spans, no low-luma spans; 0 black head/tail frames; loop-seam MAE 0.58 (PSNR 41.18 dB). The loop was also reviewed by eye at desktop and mobile sizes.

**Tool limitation:** the installed standalone Bloodshot 0.1.1 binary's `project render/still` path failed here with `cannot run .../scripts/bloodshot` (and the hidden `_project-render` helper is not available in the installed binary), so the `bloodshot project` renderer was not used to author the film. The film was authored as deterministic Canvas 2D and Bloodshot was used for QA, contact sheets and frame inspection instead, within the task's "analyze, prepare, review or QA original assets" allowance.

## Page behaviour worth knowing

- Primary download links are written as `href="/bloodyagent-source.zip"` in HTML, with `data-local-href="./bloodyagent-source.zip"` so `file://` previews still download locally.
- The confirmation-gate demo is an **illustrative page simulation only**. It never sends input anywhere. It mirrors the 15-second, single-use, confirm/cancel/expiry states of the real controller.
- The custom provider protocol selector updates the `BLOODYAGENT_API` snippet and endpoint hint. It does not persist anything.
- Copy buttons use the Clipboard API where available and fall back to a temporary textarea selection.
- No cookies, local storage, analytics, remote fonts or third-party scripts.

## Visual system

- **Base:** `#080405`, warm ink `#f7ece7`, arterial red `#ff2745`, blush `#ffb8c3`.
- **Paper insert:** `#f1e5df` with ink `#1a0a0e` for the “two speeds” instruction sheet; keeps the page from reading as one continuous dark theme.
- **Type:** Bricolage Grotesque (display/body), Instrument Serif italic (emphasis), DM Mono (labels/code).
- **Motifs:** the droplet-with-waveform icon, coral waveform bars, dotted stage grids, thin print rules, chapter labels, lowercase labels, oversized serif/sans mixes.
- **Motion:** only the loop, the gate demo ring, subtle hover lifts and the pulse on the armed gate; all disabled or reduced under `prefers-reduced-motion`.

## Checks run

- `node --check app.js`
- Automated headless-Chromium layout sweep at 1440, 390 and 320 px: no horizontal overflow, images and video loaded, fonts loaded, no console errors; interactive states exercised (gate arm/confirm/cancel, provider tabs, protocol switch, copy button, mobile menu, film controls, reduced-motion behaviour, 15 s expiry).
- HTML sanity: duplicate-ID scan, anchor target check, single `<h1>`, every `<img>` has alt text, every link has an href.
- `bloodshot qa` and `bloodshot sheet` on the loop frames.

For a local download, run `make source` in the repository root. The site
deploys from `site/` on Vercel and generates a fresh archive for each Git build.
