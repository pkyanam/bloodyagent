# Linux

Source: https://bloodyagent.com/docs/linux
All pages: https://bloodyagent.com/llms.txt

> The CLI runs teammates, routines and the daemon headlessly.

Linux is **headless only**. The CLI runs teammates, routines, the daemon and the Boat client. There is no desktop control, microphone or screen capture.

| Platform | Backend | Status |
| --- | --- | --- |
| macOS | Native helpers | Desktop control and teammates |
| Linux (X11, Wayland, Omarchy) | Native CLI and daemon | Headless only. Ubuntu and Arch CLI tested |
| Windows, iOS, Android | None | Unsupported |

## Run the CLI

Linux binaries stay at 0.2.0. Download [Linux x86_64](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/bloody-linux-x86_64) or [Linux arm64](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/bloody-linux-arm64), verify it against [SHA-256](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.0/SHA256SUMS), and install it as `bloody` on your PATH. Model calls need curl.

```sh
bloody agent add ivy 'Design reviewer'
bloody chat ivy 'Suggest a title'
bloody routine every weekly ivy 604800 'Summarize recent decisions'
bloody daemon
```

The workspace defaults to `~/.bloodyagent`, or `BLOODYAGENT_HOME` if set. Directories must be mode 0700. See [CLI reference](https://bloodyagent.com/docs/cli.md) and [Routines](https://bloodyagent.com/docs/routines.md).

## Docker

```sh
make container
docker volume create bloodyagent-data
docker run --rm -v bloodyagent-data:/data bloodyagent:local agent list
docker run --rm -v bloodyagent-data:/data --env-file /absolute/private/provider.env bloodyagent:local daemon
```

Use the same volume for commands against that workspace. Keep the provider environment file outside the repository. Docker administrators can inspect process environments.

## Not available

Screen capture, desktop helpers and the microphone require macOS. The X11 and Wayland host contracts in `docs/hosts.md` are designs for future work, not support. [Boat](https://bloodyagent.com/docs/boat.md) is read-only and does not execute jobs remotely.
