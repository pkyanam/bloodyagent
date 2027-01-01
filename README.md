# bloodyagent

Give your Mac a goal by voice. Try “Find the total in this document and tell me what it includes.” Hex transcribes on your Mac. A [Blood](https://blood-lang.org/) controller decides what to do locally, asks your model about the screen and shows results at the notch. Speak again to steer, or move the mouse or type to take over.

[Website](https://bloodyagent.com) · [Source](https://github.com/pkyanam/bloodyagent) · [MIT license](LICENSE)

**Early macOS build.** Use it on a non-sensitive desktop. It can send real input to the focused app. A successful input event doesn't establish that the app did what you intended.

## Get the app or CLI

[Download the signed and notarized Mac app 0.2.1](https://github.com/pkyanam/bloodyagent/releases/download/v0.2.1/bloodyagent-macOS-arm64.zip) · [CLI binaries and checksums](https://github.com/pkyanam/bloodyagent/releases/tag/v0.2.0)

**Upgrade from 0.2.0 before using desktop control.** The update corrects scroll and click targeting.

The Apple silicon app includes the official Hex worker and English Parakeet speech model. Move the extracted app to Applications. Open the speech bubble for chat without a microphone. Connect a [model](#free-form-requests) for free-form tasks.

The standalone `bloody` CLI runs teammates and the daemon on macOS and Linux. Download the matching binary, verify its SHA-256 against the release, and install it as `bloody` on your PATH. From a source checkout, `make install-cli` installs to `~/.local/bin` and backs up an existing command. Model calls use the system network stack on macOS; the Linux build needs curl built with OpenSSL 3.5 or newer and has no desktop or microphone driver. See [network and system cryptography](docs/network.md) and `bloody security`.

```sh
bloody agent add ivy 'Design reviewer'
bloody agent look ivy 1-492*1
bloody agent mascot ivy --svg --size 256 --style a > ivy.svg
bloody memory set shared project 'Field notes'
bloody chat ivy 'Suggest a title'
bloody handoff ivy atlas 'Review the title'
bloody daemon --once
bloody history atlas
```

[Teammates, routines and Docker](docs/teammates.md) · [Mascots and styles](docs/mascots.md) · [Boat sign-in and inspection](docs/boat.md) · [Network and system cryptography](docs/network.md) · [Optional continuous perception](docs/perception.md) · [Benchmarks](benchmarks/README.md)

## Build on Apple silicon

Requires macOS 15 or newer, Xcode Command Line Tools and Blood (tested with 0.0.28). On macOS 26 and newer the panel uses Apple's glass controls.

```sh
git clone https://github.com/pkyanam/bloodyagent.git
cd bloodyagent
make setup
make build
open .build/release/bloodyagent.app
```

For stable permission grants, move the built app into Applications before your first launch. Local builds use ad hoc signing by default. To sign with a local development certificate, use `make build IDENTITY="Apple Development"`.

`make setup` reuses an installed [Hex 4](https://anoma.ly/hex/blood/) and English Parakeet 0.6B speech model when available. Missing dependencies download separately to `~/Library/Application Support/bloodyagent`. The build checks pinned downloads and the Hex signature. The model download is about 697 MiB. `make bundle` embeds a verified copy of the official Hex app, keeping the model separate. Hex, model weights and fonts have their own licenses. See [Hex notices](https://github.com/anomalyco/hex/blob/fbcfd2e5fcd4a24a55d00f583ae6073b3be2dc33/THIRD_PARTY_NOTICES.md).

## First session

1. Hover at the top center of your display. Choose **Start control** or press **Control–Option–Space**. The microphone stays off until you start. **Try practice** switches to local previews with no actions or screen capture.
2. Allow Microphone and Input Monitoring in System Settings → Privacy & Security. Reopen the app after granting Input Monitoring. Say “Open Safari”. Enable Accessibility for scrolling, clicks and keyboard actions. Enable Screen Recording only if you want a configured provider to see the main display.
3. Put a scrollable document in front. Say “scroll down” or “open Notes and scroll down”. Clear local commands can begin before you finish speaking. A short sequence of reversible commands can run locally. A new utterance or manual takeover clears queued steps.
4. Review clicks, typing, Return, undo and model-proposed app launches or keys. Say **confirm** or use **Control–Option–Return** within 15 seconds. Escape cancels. Check the target before approving a send, purchase, deletion or change to access.
5. Mouse or keyboard input pauses control. Use the shortcut to resume, or double Escape to quit.

## Free-form requests

Hex processes audio locally. A model server is optional for local commands. With a provider configured, other requests can send the transcript, recent actions and a JPEG of the main display. Without screen permission the model can answer, ask a follow-up or propose opening an app. In Control, keep private material off the main display. Practice stays local.

For [OpenCode Go](https://opencode.ai/docs/console/go/), sign in using the OpenCode CLI at `~/.opencode/bin/opencode`, then:

```sh
bloody provider use opencode-go
```

The adapter reads the active Go key through the CLI for each request and uses the official OpenAI-compatible Go endpoint with `deepseek-v4.1-flash`.

For any other service that speaks the OpenAI or Anthropic format, give the key on standard input:

```sh
pbpaste | bloody provider set https://HOST/v1 --model NAME --key-stdin
bloody provider status
bloody provider remove
```

macOS asks for Touch ID or your password first, because this decides where every bot's chats go. The key is kept in the Keychain together with that address and is never sent to another one.

Environment variables win over a saved service. Keep secrets outside the repository.

| Variable | Meaning |
| --- | --- |
| BLOODYAGENT_BASE_URL | HTTPS base including the API version, or local loopback HTTP |
| BLOODYAGENT_MODEL | Model that supports structured text, plus image input for visual tasks |
| BLOODYAGENT_API_KEY | Provider secret |
| BLOODYAGENT_API | chat (default), responses, or anthropic |
| BLOODYAGENT_SERVICE_TIER | Optional service tier on supported models |
| BLOODYAGENT_PROVIDER_SORT | Optional OpenRouter preference such as latency or throughput |

Model replies appear below the notch. You can pause to scroll or select text. The next free-form request can include one previous exchange from the same session for up to 45 seconds. Cancel or pause to clear that context.

Visual tasks use a fresh observation per step, with an eight-step limit. Premium inference is optional. Network time, image processing and time to first output can dominate a short action. Measure end-to-end response on your own provider.

## MiMo video preview

Sign in to OpenCode Go using `~/.opencode/bin/opencode`. In the notch, open the gear, turn on **MiMo video**, then start **Control** with Screen Recording allowed. Try changing tabs and asking “What changed?” The switch resets at launch. Practice never captures your screen.

While listening, bloodyagent samples the main display locally. A visual request sends your task and up to five ordered frames from the last two seconds to MiMo V2.6 Flash through Go. MiMo describes what changed and what is visible. DeepSeek V4.1 Flash then receives the last frame as the current screen, your task, recent context and MiMo's description, and chooses the next action. Each visual step makes two Go requests. During startup, before a clip is available, DeepSeek receives only the latest frame. If MiMo fails or times out, DeepSeek still receives the latest frame and a note that video interpretation was unavailable. Keep sensitive windows out of view. This switch explicitly selects Go for visual requests even with a different default provider. See [capture details](docs/perception.md).

To ask about a file without granting desktop control, run

```sh
bloody video demo.mp4 "What changed between the first and last frames?"
```

This sends the entire MP4, including any audio, to MiMo through Go. MiMo only answers; it does not choose desktop actions. Use a regular file up to 6 MiB. The command only prints an answer. Both video options use your Go allowance independently of the default provider marker.

## Optional SkyCUA server

The built-in client ports the [SkyCUA](https://github.com/Accio-org/SkyCUA) desktop request, action and progress checks to Blood. To try an existing inference server, quit bloodyagent and launch it from the shell with the server address.

```sh
BLOODYAGENT_SKYCUA_URL=http://127.0.0.1:8000 /Applications/bloodyagent.app/Contents/MacOS/bloodyagent
```

Use HTTPS off the local machine. Set `BLOODYAGENT_SKYCUA_KEY` separately if required. Visual requests go to `/v1/cua/act` with the current JPEG, task, recent actions and conversation context. No older images are attached. Text-only requests still use your regular provider.

The client requests dual routing, flags repeated actions or unchanged frames and requires native verification for completion. It accepts one supported action at a time. Local approvals still apply. The app does not include SkyCUA weights or a training runtime. See [attribution and changes](NOTICE).

## One core per workspace

The app and every command now talk to one long-lived process, `bloody core`,
over a private local socket in the workspace folder (`core.sock`, mode 0600,
same user id only). It owns the journal, turns, screen leases, the secret
form's socket and timers. It starts on demand, answers in milliseconds, and
stops by itself when nothing is open, running or scheduled. Each turn runs in
a worker process (`bloody core turn`) off the core's event loop, one turn at a
time per bot and several bots at once, so one bot's slow model or long command
never blocks another bot, history, events, approvals or stop. `bloody daemon`
stays attached as a daemon client; `bloody core watch` prints journal events.

```sh
bloody core status          # is a core running, since when, connected clients
bloody core stop | restart  # restart replaces an idle core, never running work
bloody core keepalive on|off  # keep it after clients leave (off by default)
bloody access full --confirm  # asks for Touch ID or the login password; off never asks
```

Calls that raise power (full access on, limits up, keeping a secret) are asked
by the core itself through LocalAuthentication, bound to the exact request,
single use and short-lived; bots cannot ask, and `access.json` carries a seal
the core checks. The wire protocol, client library and the exact guarantees
are in [docs/core-protocol.md](docs/core-protocol.md).

## Development

```sh
make check
make test
make bench
blood run -- replay tests/hex.ndjson
.build/release/bloodyagent.app/Contents/MacOS/bagcore doctor
```

Replay uses synthetic speech events and prints decisions without acting. Bench measures decoding and local matching only. For speech timing, `bagcore probe FILE.pcm` replays 10 ms packets in real time. Each packet is byte 0x76 followed by 160 mono signed 16-bit little-endian samples at 16 kHz. Override speech paths with `BLOODYAGENT_HEX` and `BLOODYAGENT_SPEECH_MODEL`.

The controller, AppKit panel, audio capture, input helper and model adapters are Blood packages. The design takes inspiration from [SkyCUA](https://arxiv.org/abs/2612.48821) and its [implementation](https://github.com/Accio-org/SkyCUA). Model serving and training remain external. See the [host interfaces](docs/hosts.md) for the Windows, Linux, Omarchy and mobile roadmap. Only macOS has a working backend.
