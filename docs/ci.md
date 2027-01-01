# Checks on GitHub

Every push to `main` or `next`, and every pull request, runs `CI`. The one check to look at is **CI passed**.

| File | Does |
| --- | --- |
| `ci.yml` | Decides what is needed and starts the parts |
| `policy.yml` | Our own rules (100% Blood, versions, silenced warnings) and the safety of the workflows |
| `test.yml` | Check, lint and tests for each package on each system |
| `build.yml` | Builds `bloody` and tries it: Linux, macOS, Windows |
| `site.yml` | Links, and docs that match their source |
| `nightly.yml` | The same tests with the newest Blood |
| `release.yml` | Started by hand. Adds Linux programs with proof of origin to a draft release. Never publishes |

To change what is tested, edit `.github/ci/targets.json`. To change Blood, edit `.github/ci/toolchain.json`; the checksum is required. `"required": false` reports a system without blocking anything. Windows is there for now.

No secrets are stored. The Mac app is signed and notarized on the owner's Mac. Actions are pinned to exact commits.
