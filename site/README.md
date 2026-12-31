# bloodyagent.com

Open `index.html` directly in a browser. The site uses static HTML, CSS, vanilla JavaScript and self-hosted fonts. No local server or package installation is required.

Run `make source` at the repository root to create the local download from the current commit. The file is ignored by Git. Production deploys from the `site/` directory on Vercel. The build command in `vercel.json` generates the source archive when it is missing.

The [app README](../README.md) explains voice control, permissions and provider setup. See [third-party notices](THIRD-PARTY.md) for asset credits.

## Interactive examples

The microphone and comparison artwork use procedural two-color halftones.
The MacBook replay uses 1280 × 832 logical points and a 185 × 33.5 pt camera gap.
It illustrates a DeepSeek scroll and read on the sample field notes. The teammate
conversation uses real app captures in a separate test workspace. The timings
are the logged provider durations. The approval interaction sends nothing.

`metrics.json` is the output of `make metrics` on the M4 with the local size-optimized CLI.
Refresh the displayed numbers in `app.js` and `index.html` when replacing it.
The Mac replay is a silent Bloodshot render of the site simulation.

The Voice tab uses `voice-metrics.json` from five real-time replays through
the 0.2.0 distribution build. This is a measurement of one synthesized phrase
on one machine. It excludes desktop input, network time and cold startup.
