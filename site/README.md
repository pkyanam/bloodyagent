# bloodyagent.com

Open `index.html` directly in a browser. The site uses static HTML, CSS, vanilla JavaScript and self-hosted fonts. No local server or package installation is required.

Run `make source` at the repository root to create the local download from the current commit. The file is ignored by Git. Production deploys from the `site/` directory on Vercel. The build command in `vercel.json` generates the source archive when it is missing.

The [app README](../README.md) explains voice control, permissions and provider setup. See [third-party notices](THIRD-PARTY.md) for asset credits.

## Interactive examples

The microphone and cursor in `art.js` use a two-tone halftone pattern. The
waveform responds to the pointer and respects reduced motion. The desktop,
notch, field notes and approval example in `app.js` are local simulations.
They do not access a microphone, send a message or call a provider. The
approval demo cancels when you move over the draft and expires after 15
seconds. Use the Terminal or Coding agent tab to copy build instructions.

The first example replays two decisions from DeepSeek on images of the
illustrated document. It chose to scroll on the first image and read the
elevation on the second. The browser animates those steps locally.

`field-notes.html` is a real scrollable test document. Its second page
generates a fresh sample ID on each load. Ask bloodyagent for both the ID
and elevation to check that it read the current page. The website cannot
see the app or grant it permission to capture the display.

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

Bloodshot 0.1.1 was used as the QA, inspection and contact-sheet tool for the original loop frames:

```sh
bloodshot qa --frames frames --fps 30 --flicker --seam --json
bloodshot sheet --in frames --count 12 --cols 4 --tile-w 480 --labels --gap 8 --out contact-sheet.png
bloodshot image probe assets/bloodyagent-loop-poster.webp
bloodshot image probe assets/control.png
```
