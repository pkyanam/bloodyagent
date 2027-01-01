# Connect a model

Source: https://bloodyagent.com/docs/models
All pages: https://bloodyagent.com/llms.txt

> Use OpenCode Go, your own endpoint or a SkyCUA server.

A model server is optional for local commands. With a provider configured, free-form requests can send the transcript, recent actions and a JPEG of the main display. Without screen permission the model can answer, ask a follow-up or propose opening an app.

## OpenCode Go

Sign in with the OpenCode CLI, then opt in with an empty marker file:

```sh
mkdir -p "$HOME/Library/Application Support/bloodyagent"
touch "$HOME/Library/Application Support/bloodyagent/opencode-go"
```

Restart bloodyagent. The adapter reads the active Go key through `~/.opencode/bin/opencode` for each request and uses the official OpenAI-compatible Go endpoint with `deepseek-v4.1-flash`. Remove the marker to opt out. MiMo video and `bloody video` also use Go, independently of the marker.

## Your own endpoint

Set the variables and launch the app binary from that shell:

```sh
BLOODYAGENT_BASE_URL=https://api.example.com/v1 \
BLOODYAGENT_MODEL=your-model \
BLOODYAGENT_API_KEY=secret \
/Applications/bloodyagent.app/Contents/MacOS/bloodyagent
```

| Variable | Meaning |
| --- | --- |
| `BLOODYAGENT_BASE_URL` | HTTPS base including the API version, or local loopback HTTP |
| `BLOODYAGENT_MODEL` | Model with structured text output, plus image input for visual tasks |
| `BLOODYAGENT_API_KEY` | Provider secret |
| `BLOODYAGENT_API` | `chat` (default), `responses` or `anthropic` |
| `BLOODYAGENT_SERVICE_TIER` | Optional service tier on supported models |
| `BLOODYAGENT_PROVIDER_SORT` | Optional OpenRouter preference such as latency or throughput |

An explicit URL overrides Go. Keep secrets outside the repository.

## SkyCUA server

Quit bloodyagent, then launch it with the server address:

```sh
BLOODYAGENT_SKYCUA_URL=http://127.0.0.1:8000 \
/Applications/bloodyagent.app/Contents/MacOS/bloodyagent
```

Use HTTPS off the local machine. Set `BLOODYAGENT_SKYCUA_KEY` separately if the server needs it. Visual requests go to `/v1/cua/act` with the current JPEG, task, recent actions and conversation context. No older images are attached. Text-only requests still use your regular provider. The client accepts one supported action at a time and local approvals still apply. The app does not include SkyCUA weights or a training runtime.

## Vendor CLI

For a single foreground text reply, ask an installed, signed-in vendor CLI instead:

```sh
bloody ask codex ivy 'Refine this brief'
```

See [Teammates](https://bloodyagent.com/docs/teammates.md) for what is sent and the limits. [Privacy](https://bloodyagent.com/docs/privacy.md) lists what leaves the Mac in each mode.
