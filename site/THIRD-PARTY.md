# third-party notices & attribution

`bloodyagent` is released under the MIT License. The full license text and copyright notice are in [LICENSE](LICENSE).

This site is static HTML, CSS and JavaScript with self-hosted fonts and an original silent motion loop. It loads no third-party scripts, analytics, IFrames or remote fonts at runtime.

## Fonts (SIL Open Font License 1.1)

The following font files are self-hosted under `assets/fonts/` and `demo/fonts/`. Their license texts are kept in `assets/licenses/`.

| Family | Used for | Copyright | License |
| --- | --- | --- | --- |
| Bricolage Grotesque | bundled in `assets/fonts/`, not loaded by current pages | © 2022 The Bricolage Grotesque Project Authors | [OFL-Bricolage](assets/licenses/OFL-bricolagegrotesque.txt) |
| Instrument Serif | site and loop display italic | © 2022 The Instrument Serif Project Authors | [OFL-Instrument Serif](assets/licenses/OFL-instrumentserif.txt) |
| DM Mono | site and loop labels, code | © 2020 The DM Mono Project Authors | [OFL-DM Mono](assets/licenses/OFL-dmmono.txt) |
| Anton | wordmark, display type and films | © 2020 The Anton Project Authors | [OFL-Anton](assets/licenses/OFL-anton.txt) |

## Product films

Bloodshot rendered `notch.mp4` from the MacBook simulation and `teammates.mp4` from a sequence of local CLI commands. The two chat images show a test workspace in the native app with real model responses. Both films are silent.

## Original loop

`assets/bloodyagent-loop.mp4`, `assets/bloodyagent-loop.webm`, `assets/bloodyagent-loop-poster.webp` and `assets/bloodyagent-loop-poster-sm.webp` are frames from an original 9-second silent loop authored for this site. Its deterministic Canvas 2D source is [demo/film.html](demo/film.html).

- No third-party footage, photography, screenshots of a person's desktop, music, sound effects or other media are used in the loop. It has no audio track.
- The loop is original motion design: kinetic type, vector shapes and procedural grain drawn in code.
- Photosensitivity and frame-health checks were run with Bloodshot 0.1.1 (`bloodshot qa --flicker --seam`); see the site README for the recorded result.
- `assets/practice.png` and `assets/control.png` are original captures of the project's native macOS panel. `assets/bloodyagent.svg` is the project's original icon artwork.

## bloodyagent source and dependencies

- **Blood** — the language and compiler used to write the runtime. Separate project by Anomaly at [blood-lang.org](https://blood-lang.org); MIT licensed. Only the site's own fonts and Bloodshot use are covered by this file.
- **Hex 4 beta** — downloaded by `make setup` and included as a vendor-signed helper in the macOS release. See the [Hex third-party notices](https://github.com/anomalyco/hex/blob/fbcfd2e5fcd4a24a55d00f583ae6073b3be2dc33/THIRD_PARTY_NOTICES.md) for its terms.
- **Parakeet Unified English 0.6B** — speech recognition model included in the macOS release. See the [NVIDIA Open Model License](https://github.com/pkyanam/bloodyagent/blob/main/licenses/Parakeet-LICENSE.txt) and accompanying notice.
- **OpenCode Go** — optional visual provider route. Credentials stay in the user's OpenCode CLI and are governed by the user's agreement with that service.

## Ideas and papers

- The fast/slow decision pattern is inspired by **SkyCUA** (arXiv:2612.48821), [arxiv.org/abs/2612.48821](https://arxiv.org/abs/2612.48821). The Blood port of the client and progress checks is credited in [NOTICE](https://github.com/pkyanam/bloodyagent/blob/main/NOTICE). SkyCUA weights and footage are excluded. The direct command layer is deterministic code in this repository; generic vision providers do not reproduce the paper's trained action heads.

## Mascot inspirations

The teammate mascots ("living drops") and their drawing code are original; the native renderer uses only Apple's CoreGraphics, CoreFoundation and ImageIO system frameworks. Their design was informed by reading seven MIT-licensed avatar projects — [dotfaces](https://github.com/briantrp/dotfaces), [Blobmates](https://github.com/dhri-yama/blobmates), [aaavatars](https://github.com/rsmdt/aaavatars), [agent-avatar](https://github.com/awflow/agent-avatar), [agent-face](https://github.com/joyboy-sats/agent-face), [mimo](https://github.com/kevinkenfack/mimo) and [Persona](https://github.com/GeetEditz/Persona). No code, data or artwork was ported. Full notices are in [THIRD-PARTY.md](../THIRD-PARTY.md) at the repository root.

## Tools

- **Bloodshot 0.1.1** — used for editorial QA, contact sheets and pixel probes on the original loop frames (`bloodshot qa`, `bloodshot sheet`, `bloodshot image probe`). Bloodshot is not a runtime dependency of the site.
