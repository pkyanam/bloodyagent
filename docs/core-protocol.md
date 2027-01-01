# Core protocol (v1)

Status: implementation on branch `core` (merged with `origin/next` 2745b54:
network layer, MCP, generated interface, mascots, node). One long-lived process
per workspace, `bloody core`, owns the journal, turns, leases, connections,
secrets and timers; turns run in worker processes off its event loop.
The app, every command, `bloody daemon`, and the NODE and MCP agents are clients.
This page is the wire contract; the client library is `core_client.blood`.

## Socket

- Path: `<workspace>/core.sock` (the workspace folder commands already use:
  `BLOODYAGENT_HOME`, else `~/Library/Application Support/bloodyagent/team` on
  macOS, `~/.bloodyagent` on Linux). Mode `0600` inside a `0700` folder.
- On accept the core reads the peer credentials from the OS and accepts only
  the same user id (`std.sys.Unix.peer`). Anyone else gets
  `{"ok":false,"error":"not the same user"}` and is closed. There is no
  network listener, no TCP, no token to steal.
- One JSON object per line, UTF-8, `\n` terminated. Request lines are capped
  at 1 MiB (`CORE_MAX_LINE`); a longer line is answered with `too_large` and
  the connection is closed. A connection that does not drain its replies is
  dropped cleanly once its outbound buffer would exceed 1 MiB (`dropped`
  counts it); it can never slow down another client or the core.

## Envelope

Request: `{"v":1,"id":"<string>","op":"<op>","args":{...},"caller":"..."}`

- `v` is required; `id` is echoed verbatim (string or number); `args` is
  optional; `caller` is optional and only a *help* for the bot mark below.
- Reply, exactly one per request:
  - `{"v":1,"id":...,"ok":true,"result":{...}}`
  - `{"v":1,"id":...,"ok":false,"error":{"code":"...","message":"..."}}`
- Event, pushed only to subscribed connections:
  `{"v":1,"event":"journal","seq":<journal entry id>,"at":<unix seconds>,"data":<Entry>}`

Version rules: `v` missing → `unsupported_version` ("Missing protocol
version…"); `v > 1` → `unsupported_version` ("This client speaks protocol vN,
newer than this core (v1). Update the core: bloody core restart."); `v < 1`
→ "older than this core (v1). Update the bloody command or app." All carry
`detail: {"supported":[1],"min":1,"max":1}`. An unknown op with a good
version gets `unknown_op` naming the op. Invalid JSON is `bad_json`.

## Operations

| op | args | result |
| --- | --- | --- |
| `ping` | – | `pong, protocol, pid, startedAt, uptimeMs` |
| `hello` | – | core name, protocol range, ops, list of raising-power ops |
| `status` | – | pid, home, socket, startedAt, uptimeMs, clients, subscribers, daemonClients, turnsRunning, queuedTurns, routines, journalEntries, requests, dropped, keepAlive, pendingSecrets |
| `subscribe` | `from` (last seen seq) | `subscribed, from, latest, clamped`; then every journal entry with `id > from`, from the journal itself, then live |
| `unsubscribe` | – | stops events on this connection |
| `cli` | `argv`, `stdin` | runs one journal/team command (`agent`, `agent mascot`, `memory`, `routine`, `emit`, `handoff`, `approve`, `deny`, `pending`, `history [--text]`, `replay`, `provider`, `ui-text`, `ui-action`, `chat`, `post`, `ask`, `daemon --once`) and returns `stdout`, `exit` — the same rows and exit code the standalone command printed. A command that starts a turn is answered when that turn finishes (see Life cycle) |
| `daemon.start` | – | marks this connection as a daemon client; the core starts due routines and queued turns in workers, rows arrive as `journal` events |
| `turn.finish` | `token`, `job`, `kind` (`reply`|`error`), `text` | worker → core only: ends the running turn with this token; the core redacts, splits any generated interface, appends the reply/error row, answers the waiting `cli` client and starts the next waiting turn |
| `daemon.stop` | – | clears that mark |
| `turn.cancel` | `agent` (`*` for all) | a person ends the running or waiting turns of bots that have no shared computer, at once; each gets one `Stopped.` row; returns `stopped`. A turn on a computer stops through its cancel marker instead, after its remote command. Refused for bot-marked callers |
| `hold` | – | keeps the core alive while the connection is open (secret form) |
| `lease` | `computer`, `event` (`request`, `renew`, `input`, `screenshot`, `release`, `tick`, `person_take`, `person_handback`, `stop_all`), `bot`, `fence`, `reason` | `accepted, code, state` from the lease engine |
| `leases` | – | computer ids that have a lease |
| `secret.expire` | – | sweeps expired secrets, returns `expired` |
| `power` | `action`, `argv` or `id` | see below |
| `stop` | `ifIdle` | explicit stop ends every running and waiting turn now (workers killed, one `unknown` row each, waiting clients get that row and exit 1), replies `stopping:true` and stops. `ifIdle:true` (used by `core restart`) refuses with `busy` while any turn is running or waiting, so an update never interrupts work |

Folded secret socket: legacy lines `{"op":"ping"|"status"|"next"|"submit"|
"cancel"|"delete"|"keep","id":...,...}` (no `v`, no `args`) are answered in
the old single-object reply shape so existing forms work. `secret.sock` is
gone. `keep` through that path asks the person (below). Values still travel
form → core → vault and never appear in a reply, journal or event.

## Subscriptions and resume

`seq` is the journal entry id (1, 2, 3…). A subscriber from `from` gets the
entries after it from the journal, so resume works for any age, not only
within a ring buffer. `clamped:true` means `from` was ahead of the journal
and the core started at the latest entry. The app keeps one subscription and
refreshes when a relevant journal kind arrives (`ui/feed.blood`).

## Life cycle

- **Start on demand.** `core_ensure_running` pings; if nothing answers it takes
  `<workspace>/core.lock`, re-checks, spawns `<self> core serve` detached, and
  releases the lock *before* waiting for the socket. The server takes the same
  lock around "is the socket live? unlink, bind", so concurrent starts leave
  exactly one core. `bloody core serve` runs it in the foreground.
- **Ready.** `core serve` binds and answers ping in a few milliseconds (test
  asserts < 50 ms wall clock from spawn to pong on this Mac).
- **Stops by itself** when no client is connected, no turn is running or
  waiting, no live screen lease still needs its timer, and keep-alive is off
  (600 ms grace). Routines are driven by an attached daemon client, which
  counts as open.
- **Keep-alive** (`core-settings.json`, off by default): on → stays after
  clients leave until `bloody core stop` or `bloody core keepalive off`.
  launchd/systemd units are opt-in documentation only; the core never installs
  them.
- **`bloody core status [--json] | stop | restart | keepalive on|off | protocol`**.
  `stop` and `restart` refuse with `busy` while a turn is running: an update
  replaces an idle core and never interrupts work.
- **Turns never block the core.** A turn runs in a worker process,
  `bloody core turn`, started by the core (a process, not a task, because the
  turn code — model HTTP, sandbox commands, approvals — uses the
  single-threaded host services and blocking calls). The core appends the
  `claim`, writes the Turn to a private file in `<home>/.core-turns`, spawns
  the worker in its own process group, and returns to its event loop. At most
  `CORE_MAX_TURNS` (4) turns run at once and at most one per bot; further
  turns wait (claimed) in order. A `cli` request that started a turn is
  answered later when the worker reports `turn.finish`; the connection stays
  free for events and other requests meanwhile. The worker reads the Turn,
  runs the skill/computer/teammate/vendor work, and hands back only
  `(kind, text)`; the core alone writes the lifecycle rows and the reply
  (redaction, `genui_split_reply`, `ui`/`ui_error`/text). Tool, approval,
  lease and secret rows are appended by the turn's existing helpers under the
  journal lock; the core takes the same lock and refreshes its Book before
  every lifecycle append.
- **Crash safety.** On start: a torn tail (kill -9 mid write) is cut at the
  last newline and kept in `events.jsonl.torn`; the journal is replaced
  atomically; leftover `.core-turns` files are removed. Every turn is claimed
  in the journal when it is queued, before any model, tool or vendor call. A
  claim with no reply/error after it becomes one `unknown` entry on the next
  start and is never run again. A worker that dies without reporting (kill
  -9, crash, OOM) is noticed by its exited process handle: the core appends
  one `unknown` row for that turn, answers its waiting client with exit 1 and
  never restarts it. Each worker keeps a small `/bin/sh` watchdog in a
  separate process group; when the worker exits — including when the core
  itself is killed with SIGKILL — it kills the worker's process group and
  direct children, so no worker outlives the core. Leases past their time are
  swept before the first client is served. The first core start on an old
  workspace copies `events.jsonl` to `events.jsonl.pre-core` once and writes
  `core-workspace.json`.

## Proving it is you

Ordinary ops are reads and work that stays inside existing grants. Raising
power is the `power` op (and anything `power.*`):

| action | used by |
| --- | --- |
| `access.full`, `access.limits` | `bloody access full --confirm`, `limits` with a limit flag |
| `access.off` | `bloody access off`: done by the core at once, never asks, because it only takes power away |
| `access.policy`, `pair.device`, `server.local`, `source.grant`, `source.reenable` | defined; reply `not_implemented` until their commands move into the core |
| `secret.keep` | `keep` of a saved secret; `secret.reveal`/`secret.read` are always refused |

1. **Bot mark.** A core-spawned child or a caller presenting
   `BLOODYAGENT_CALLER=bot:…` (or a connection already marked) is refused
   with `forbidden` before any approval is requested. The mark is a help, not
   the protection: a bot that clears its environment still meets step 2.
2. **Person approval.** The core itself calls `CoreApprover.approve`, bound to
   a digest of `action`, exact `argv`, a fresh 128-bit nonce and an expiry
   two minutes ahead (`CORE_APPROVAL_TTL_MS`, which includes the time to read the sheet). On macOS the live approver asks
   LocalAuthentication (`LAContext`, `LAPolicyDeviceOwnerAuthentication`:
   Touch ID or the login password) in the core process. The approval is
   consumed once, immediately, and only if digest, nonce and time still
   match; every replay is a new request with a new nonce and asks again.
   Tests use `CoreApprover.Fake` and never reach the system prompt.
3. **Seal.** `access.json` (the file that can raise power) is written only by
   the core through the approved command and carries `access.json.seal`
   (HMAC-SHA-256 over the exact bytes; key is 256 random bits in an
   owner-only file outside the workspace: `~/Library/Application Support/
   bloodyagent/core.seal.key` on macOS, `~/.config/bloodyagent/core.seal.key`
   on Linux). Before start and before any turn the core verifies it: an
   unsealed or changed file is copied to `access.json.unsealed`, reset to the
   defaults (full access off), re-sealed, and an error row explains why.
4. **Linux without a screen.** The live approver returns
   `approval_unavailable` (no window server to ask from a background core).
   Raising calls are refused. Use a terminal as the account owner or run bots
   as a separate Unix user; that separation is what protects the workspace
   there. A terminal password prompt is not implemented yet.

Guaranteed (tested): same-uid peer check; a bot-marked process refused before
prompting, including through `sh -c`; direct `access.json` edits reset by the
core; replay asks again; approval single-use and time-bound; seals fail closed.

Not guaranteed: code already running as the same user can read the seal key
file or call the socket; the seal and the mark stop workspace edits, accidents
and bot-launched commands, not a same-uid attacker with full control. On
Linux nothing here isolates two bots of the same user. The live request and
its reply are tested with macOS told to show nothing (it answers "no" at
once); a person saying yes can only be checked by hand.

### Commands outside the core that also ask

`person_confirm` (`person.blood`) asks the same system sheet, in the command's
own process, before these raise anything: `bloody node approve DEVICE`,
`bloody node policy` (a higher level, `full-access on`, `allow-exec`,
`allow-write`, a `reset` that switches something back on), `bloody mcp add
--stdio --approve-command`, higher `bloody monid limits`, and `bloody secret
keep`. Lowering never asks. The sheet names the exact change; text that came
from elsewhere is quoted on one line. Over SSH, or with nobody signed in on
the screen, macOS cannot ask and nothing changes.

On Linux there is no system sheet yet: these commands want a real terminal and
a typed `yes`. That stops accidents and scripts, not a program already running
as the same user. Run bots as another user there.

Programs started for a bot (commands on a node, local MCP servers) carry
`BLOODYAGENT_CALLER=bot:...`. With that mark `bloody` only prints help, runs
`verify` and serves `bloody mcp serve`.

`bloody provider set` asks too: it decides where every chat is sent. The key
is stored in the Keychain with the address it was entered for, and is not used
if the saved address no longer matches.

## What the core does not do yet

Policy, pairing, local MCP servers, source grants / re-enabling changed
sources, and `bloody computer lease …` CLI still run outside the core and
reply `not_implemented` through `power`. `computer`, `access status`, `skill`,
`monid`, `mcp`, `boat`, `tools`, `connect` commands still write their own
files; only the journal lifecycle, turns, leases, secrets and timers are
core-owned. A worker's tool/approval/lease rows are appended with the
journal's file lock rather than through the core's event loop, so "only the
core writes the journal" holds for claims, user rows, replies, errors and
unknowns, not literally for every kind. The watchdog is POSIX `/bin/sh`; on
Windows no watchdog runs and a worker is not killed when the core dies.
