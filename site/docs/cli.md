# CLI reference

Source: https://bloodyagent.com/docs/cli
All pages: https://bloodyagent.com/llms.txt

> Every command of the bloody CLI, checked against its source.

`bloody` runs teammates, memory, routines, the daemon and the Boat client. The Mac app and the CLI share one workspace. Run `bloody --help` for the short list.

## Teammates and memory

| Command | Does |
| --- | --- |
| `bloody agent list` | List teammates, each as a JSON line |
| `bloody agent add NAME ROLE` | Add a lowercase teammate name (1 to 32 characters) |
| `bloody agent use NAME` | Link this teammate to future Control sessions |
| `bloody agent unlink` | Disconnect future Control sessions |
| `bloody chat NAME MESSAGE` | Run a message in the foreground and print the reply |
| `bloody post NAME MESSAGE` | Queue a message for the daemon |
| `bloody history NAME` | Show the teammate's recent activity |
| `bloody memory set NAME KEY VALUE` | Save a note for a teammate or `shared` |
| `bloody memory list NAME` | List notes for a teammate or `shared` |
| `bloody memory forget NAME KEY` | Remove a note from active memory |
| `bloody ask codex\|grok NAME MESSAGE` | Ask a signed-in vendor CLI for one text reply |

Start `MESSAGE` with `@name` to address another teammate. A `MESSAGE` that starts with `/` runs a [chat command](https://bloodyagent.com/docs/teammates.md#chat-commands), for example:

```sh
bloody chat atlas '@ivy Which title is clearest?'
bloody chat ivy '/remember style Prefer concrete examples'
bloody chat ivy '/computer Find the sample ID on the next page'
bloody chat ivy '/approve 7'
```

## Routines and the queue

| Command | Does |
| --- | --- |
| `bloody handoff FROM TO MESSAGE` | Queue work from one teammate to another |
| `bloody routine every ID NAME SECONDS PROMPT` | Run on an interval, 60 to 31536000 seconds |
| `bloody routine on ID NAME EVENT PROMPT` | Run when local event `EVENT` fires |
| `bloody routine list` | List routines as JSON lines |
| `bloody routine remove ID` | Remove a routine |
| `bloody emit EVENT` | Fire a local event |
| `bloody pending` | List open work and requests as JSON lines |
| `bloody daemon [--once]` | Process queued work and due routines |
| `bloody approve ID` | Approve a `/computer` request |
| `bloody deny ID` | Deny a request |
| `bloody replay` | Print the teammate event log as JSON Lines |

`daemon --once` handles at most one job. `daemon` checks due work once per second and opens no network listener.

## Desktop and voice (macOS)

These modes need the app helpers beside the binary. `bloody doctor` prints paths, permissions and whether visual reasoning is configured.

| Command | Does |
| --- | --- |
| `bloody live` | Run a Control session in the terminal |
| `bloody practice` | Run local previews with no actions or screen capture |
| `bloody panel-live`, `bloody panel-practice` | Run the panel front end |
| `bloody panel-video` | Run the panel with MiMo video mode on |
| `bloody doctor` | Print helper, model and desktop checks |
| `bloody probe FILE.pcm` | Replay tagged 10 ms PCM packets in real time, without input |
| `bloody replay FILE.ndjson` | Replay synthetic voice events, dry run |
| `bloody bench` | Benchmark the local decision path |
| `bloody video FILE.mp4 QUESTION` | Ask MiMo about a recording up to 6 MiB |

`bloody replay FILE.ndjson` reads speech events; `bloody replay` with no file prints the teammate log.

## Boat

```text
bloody boat [--api-url URL] [--org ORG] [--json] <command>
```

Commands: `status`, `list [--all] [--filter r|s|p|t|e]`, `info <bx_...>`, `proxy`, `login --key-stdin`, `login --email ADDRESS [--new]`, `login --wait`, `logout`, `help`. The client is read-only. See [Boat](https://bloodyagent.com/docs/boat.md).

## Environment

| Variable | For |
| --- | --- |
| `BLOODYAGENT_HOME` | Workspace directory. Must be mode 0700 |
| `BLOODYAGENT_BASE_URL`, `BLOODYAGENT_MODEL`, `BLOODYAGENT_API_KEY`, `BLOODYAGENT_API` | Your model endpoint ([Connect a model](https://bloodyagent.com/docs/models.md)) |
| `BLOODYAGENT_SERVICE_TIER`, `BLOODYAGENT_PROVIDER_SORT` | Optional provider settings |
| `BLOODYAGENT_SKYCUA_URL`, `BLOODYAGENT_SKYCUA_KEY` | SkyCUA inference server |
| `BOAT_API_KEY`, `BOAT_API_URL`, `BOAT_ORG` | Boat client |

The app reads an OpenCode Go marker at `~/Library/Application Support/bloodyagent/opencode-go`. On Linux the workspace defaults to `~/.bloodyagent`.
