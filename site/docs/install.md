# Install

Source: https://bloodyagent.com/docs/install
All pages: https://bloodyagent.com/llms.txt

> Get the Mac app 0.3.0 or the standalone bloody CLI.

> **Upgrade from 0.2.0**
>
> Releases since 0.2.0 correct scroll and click targeting. Update before using desktop control.

## Mac app

### 1. Download and move it to Applications

Get the signed and notarized 0.3.0 build for Apple silicon, macOS 15 or newer. It includes the Hex worker and the English Parakeet speech model. Move the extracted app to Applications.

### 2. Open it

Open bloodyagent. The microphone stays off until you start control. [First five minutes](https://bloodyagent.com/docs/first-five-minutes.md) covers permissions.

[Download for Mac 0.3.0](https://github.com/pkyanam/bloodyagent/releases/download/v0.3.0/bloodyagent-macOS-arm64.zip) · [0.3.0 release notes](https://github.com/pkyanam/bloodyagent/releases/tag/v0.3.0)

## CLI

The standalone `bloody` runs teammates and the daemon. Download a binary, verify its SHA-256 against the release, and install it as `bloody` on your PATH. Model calls need curl.

| Binary | Version | Download |
| --- | --- | --- |
| Mac arm64 | 0.3.0 | [bloody-macOS-arm64](https://github.com/pkyanam/bloodyagent/releases/download/v0.3.0/bloody-macOS-arm64) |
| Linux x86_64 | 0.2.0 | [bloody-linux-x86_64](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/bloody-linux-x86_64) |
| Linux arm64 | 0.2.0 | [bloody-linux-arm64](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/bloody-linux-arm64) |

SHA-256: [0.3.0](https://github.com/pkyanam/bloodyagent/releases/download/v0.3.0/SHA256SUMS) · [0.2.0 for Linux](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/SHA256SUMS). [Linux is headless only](https://bloodyagent.com/docs/linux.md).

From a source checkout, `make install-cli` builds `dist/bloody` and installs it to `~/.local/bin`, backing up an existing command. See [Build from source](https://bloodyagent.com/docs/build.md).

> **Two commands named bloody**
>
> The [Bloody](https://bloodydocs.com) docs framework also installs a command named `bloody` into `~/.local/bin`. Installing both CLIs there overwrites one. Keep them in different folders.
