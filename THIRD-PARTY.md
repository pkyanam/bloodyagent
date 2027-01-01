# Third-party notices & inspirations

`bloodyagent` itself is released under the MIT License; see [LICENSE](LICENSE) and [NOTICE](NOTICE).

## Mascot design study (inspiration only — no code or data ported)

Our bot mascots ("living drops") were designed after studying seven MIT-licensed
open-source avatar projects. Each `LICENSE` file was fetched from the linked
repository on 31 December 2026 and confirmed to be the MIT License with the
copyright line shown below.

| Project | Copyright | Licence | What we studied |
| --- | --- | --- | --- |
| [briantrp/dotfaces](https://github.com/briantrp/dotfaces) | © 2021 boringdesigners; © 2026 Brian Trepto | MIT | Name-to-seed determinism, procedural outline shapes, five visual styles (including a halftone `matrix` look), and CSS-only `idle`/`thinking`/`speaking` states. |
| [dhri-yama/blobmates](https://github.com/dhri-yama/blobmates) | © 2026 dhri-yama | MIT | FNV-1a + mulberry32 seeding, separate parts data, moods, and an editor with shape/mouth/accessory cells plus reduced-motion care. |
| [rsmdt/aaavatars](https://github.com/rsmdt/aaavatars) | © 2026 Rudolf Schmidt | MIT | Separating eyes, mouth and accessories into parts; eye pose geometry; server-side rendering of the same deterministic look. |
| [awflow/agent-avatar](https://github.com/awflow/agent-avatar) | © 2026 Doan Labs; © 2026 AWFlow | MIT | Deriving independent seed axes per feature, a wardrobe of accessories, level-of-detail simplification, and pausing motion off-screen. |
| [joyboy-sats/agent-face](https://github.com/joyboy-sats/agent-face) | © 2026 Joyboy | MIT | Mapping a stable identifier (not a display name) to a reproducible character config; grouped playground controls and static SVG export. |
| [kevinkenfack/mimo](https://github.com/kevinkenfack/mimo) | © 2026 kevin Kenfack | MIT | Hash-derived faces, slot-based parts (eyes, brows, mouth, accessory), automatic detail levels by rendered size, and mood overrides. |
| [GeetEditz/Persona](https://github.com/GeetEditz/Persona) | © 2026 Persona | MIT | Seeding from a name or ID, portrait states, and honouring reduced motion and accessible names. |

**Nothing was copied or ported.** All generator code, hash functions, palette,
path geometry, art, states, UI and the SVG exporter in this repository are our
own original work written in Blood. The native renderer links only Apple's
system CoreGraphics, CoreFoundation and ImageIO frameworks; it bundles no
third-party drawing library. The projects above were used only as
design references for concepts such as deterministic seeding, part pickers and
size-aware detail. Their MIT copyright notices are recorded here with respect.

## Other third-party material

- **Blood** — the compiler/runtime; separate project by Anomaly at
  [blood-lang.org](https://blood-lang.org/). Website fonts and notices are
  listed in [site/THIRD-PARTY.md](site/THIRD-PARTY.md).
- **Hex 4**, **Parakeet**, **OpenCode Go**, **SkyCUA** and the site assets are
  covered by [NOTICE](NOTICE), [licenses/](licenses) and
  [site/THIRD-PARTY.md](site/THIRD-PARTY.md).
