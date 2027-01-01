# Shared computer (Boat sandboxes)

Each bloodyagent workspace can own one shared, persistent cloud computer: a
[Boat](https://docs.boat.dev) sandbox that every teammate can use for files,
terminal commands, processes and (through user-opened links) the desktop and
browser. It survives turns, restarts and routine runs because it lives on Boat,
not in the bloodyagent process.

The implementation is `computer.blood` (client, config, CLI, bot tool loop) and
`vision/src/agent_tools.blood` (tool-calling model requests). It talks to the
documented Boat HTTP API v1 at `https://boat.dev/api/v1` with `/usr/bin/curl`
and a credential-free argv, reusing the sign-in state described in
[boat.md](boat.md): `BOAT_API_KEY`, or `bloody boat login --key-stdin` /
`--email`. It never reads the official `boat` CLI's stored token.

Sources checked on 2026-12-31: `docs.boat.dev` (`llms.txt`, `api/v1.md`), the
OpenAPI document `https://docs.boat.dev/openapi/boat-v1.yaml`, the per-endpoint
reference pages, and `boat --help` for every command used below. No endpoint or
field in this file is guessed.

## What stays with the user

Agent tool calls can only be `run_command`, `read_file`, `write_file` and
`list_files` on an **already running** computer. These are direct user
commands, never shown to a model as tools:

| Action | Command | Why |
| --- | --- | --- |
| Create a computer | `bloody computer setup --confirm` | Starts billing. Without `--confirm` it only prints the documented price. |
| Resume / resize | `bloody computer start`, `bloody computer resize SIZE --confirm` | Starts billing on a new machine (resize = stop, then resume with a new type). |
| Fork / restore | `bloody computer fork --confirm`, `bloody computer restore NAME --confirm` | Creates another billable sandbox. |
| Delete | `bloody computer delete --confirm` | Destroys the computer and its data. |
| Saved snapshot | `bloody computer snapshot save NAME` | Saved snapshots beyond the included count cost $0.0448/day. |
| Public port or link | `bloody computer port open PORT`, `bloody computer link desktop\|browser\|terminal` | Exposes the computer, or returns a secret-bearing URL. |
| Secrets | `bloody computer config set env.NAME --stdin` | Explicitly gives a sandbox a secret of its own. |
| Network policy | `bloody computer network set ...` | Changes who can reach the computer. |

Sandbox output, files, web pages and anything a program inside the computer
writes are **untrusted data**. They are returned to the model as tool results
(truncated, plain text) and summarised in the journal as single-line inert
text. They are never parsed as bloodyagent commands, never change config, never
approve anything and never reach the command parser. The tool loop only ever
calls the four fixed Boat endpoints for commands and files on the configured
sandbox id; the model cannot choose a sandbox, host, URL, org or credential.

Credentials stay out of the computer: the default config has `noEnv: true`
(no account environment, secrets or credential files), the Boat token, model
key and local files are never sent, and env values are masked in `config get`
and in the app JSON. Inbound defaults to `boat-only`, so code inside cannot
make a port public; only `bloody computer port open` (a user command) can.

## Configuration

`<team home>/computer/config.json` (mode 0600, created by `setup` or
`config set`). `<team home>` is `BLOODYAGENT_HOME` or the platform default
from [teammates.md](teammates.md). Unknown keys and invalid values are refused.

Safe defaults: Boat's `default` (standard) size, auto-stop after 3600 s, no
account secrets (`noEnv: true`), outbound `open`, inbound `boat-only`,
snapshots and monitoring on.

| Config key | Default | Boat field | Values / limits |
| --- | --- | --- | --- |
| `type` | `"default"` | `type` | `small`, `default` (standard: 4 vCPU, 8 GB RAM, 51 GB disk), `large`, `xlarge` |
| `ttlSeconds` | `3600` | `ttlSeconds` | 1–2592000, or `null` to disable auto-stop (shown as `off` in `config set`) |
| `snapshots` | `true` | `snapshots` | false = cannot resume, fork or snapshot |
| `monitoring` | `true` | `monitoring` | false = Boat keeps no command history, processes or metrics |
| `noEnv` | `true` | `noEnv` | false lets Boat attach the account's own environment and secrets |
| `keepFiles` | `false` | `keepFiles` | only with `noEnv: true` and `from` |
| `environment` | `""` | `environment` | named Boat environment; empty omits the field |
| `name` | `""` | `name` | ≤ 120 characters; empty lets Boat name it |
| `labels` | `{}` | `labels` | ≤ 20; key `[A-Za-z0-9][A-Za-z0-9._/-]{0,62}`, value ≤ 256 bytes. `bloodyagent-workspace` is reserved for the workspace label |
| `env` | `{}` | `env` | ≤ 100 vars, names `[A-Za-z_][A-Za-z0-9_]{0,127}`, reserved Boat names refused, ≤ 64 KB. Values are secret: `config set env.NAME --stdin` only |
| `network.mode` | `"open"` | `network.mode` | `open`, `deny`, `allow`, `environment` |
| `network.allow` | `[]` | `network.allow` | 1–100 entries when `mode` is `allow`; must be empty otherwise |
| `network.inbound` | `"boat-only"` | `network.inbound` | `boat-only` or `open` |
| `network.inboundAllow` | `[]` | `network.inboundAllow` | ≤ 50 addresses/CIDRs; only with `inbound: "boat-only"` |
| `network.httpsAllow` | `[]` | `network.httpsAllow` | ≤ 50 addresses/CIDRs for managed HTTPS URLs |
| `setupScript` | `""` | `setupScript` | ≤ 64 KB, runs as the sandbox user after first start |
| `files` | `[]` | `files` | `{path, content, encoding: "utf8"\|"base64"}`, ≤ 256 KB total |
| `hostedPorts` | `[]` | `hostedPorts` | `{port, public?, localhost?, title?}`; opens public URLs at setup, so this is user-only config |
| `org` | `""` | `org` | organization id or name billed for the sandbox |
| `from` | `""` | `from` | saved snapshot name or `bsh_...` share code |
| `requireDiskRetention` | `false` | `requireDiskRetention` | refuse create/stop when the disk would not be kept |
| `failFast` | `false` | `failFast` | create only if a machine is ready now |
| `visibility` | `""` | `visibility` | `private` or `shared` (organization sandboxes only) |
| `ci` | `false` | `ci` | CI sandbox: requires `snapshots: false` and `ttlSeconds` 1–21600 |

Documented creation inputs that are **not** configurable here: `count` (always
one shared computer; refused if set) and the legacy `teamId` alias (use `org`).
`image`, `region` and `storage` are not Boat sandbox fields: every sandbox runs
Boat's Ubuntu image, there is no region selector, and disk size is fixed by
`type` (51 GB for small/default, 111 GB for large, 251 GB for xlarge) and
cannot be resized separately. `PATCH /sandboxes/{id}` fields `name`, `labels`
and `ttlSeconds` are applied live when changed with `config set`; `subdomain`
and `extendOnly` are not exposed.

## API coverage

`✓` supported by `bloody computer`, `~` partial or internal, `—` not
supported (use the official `boat` CLI or dashboard). Read-only `bloody boat`
commands from [boat.md](boat.md) are unchanged.

### Sandboxes

| Operation (OpenAPI) | Endpoint | Status | Where |
| --- | --- | --- | --- |
| List sandboxes | `GET /sandboxes` | ~ | `setup` adopts an existing sandbox with the workspace label before creating; paginates `pageInfo.nextCursor` |
| Create sandbox | `POST /sandboxes` | ✓ | `setup --confirm`, `restore NAME --confirm`; `Idempotency-Key` persisted before the call |
| Get sandbox | `GET /sandboxes/{sandboxId}` | ✓ | `status`, every command, tool-loop availability check |
| Update sandbox | `PATCH /sandboxes/{sandboxId}` | ~ | `config set name\|labels\|ttlSeconds` applies live; no `subdomain`/`extendOnly` |
| Stop and archive | `POST /sandboxes/{sandboxId}/stop` | ✓ | `stop`, `resize` (passes `requireDiskRetention`, `force`, `exact` when configured) |
| Get a stop | `GET /sandboxes/{sandboxId}/stops/{stopId}` | — | `stop --wait` polls `GET /sandboxes/{id}` until `archived` |
| Resume sandbox | `POST /sandboxes/{sandboxId}/resume` | ✓ | `start`, `resize` (with `type`, `ttlSeconds`, `freshMachine` optional) |
| Fork sandbox | `POST /sandboxes/{sandboxId}/fork` | ✓ | `fork --confirm` (new id; workspace keeps its computer); `Idempotency-Key` used |
| Recover sandbox | `POST /sandboxes/{sandboxId}/recover` | — | gap |
| Share / unshare | `POST .../share`, `POST .../unshare` | — | gap (`visibility` at create only) |
| Sandbox usage | `GET /sandboxes/{sandboxId}/usage` | — | gap |
| Sandbox activity | `GET /sandboxes/activity` | — | gap |
| Sandbox costs | `GET /sandboxes/costs` | — | gap |
| Wake periods | `GET /sandboxes/{sandboxId}/periods` | — | gap |
| Sandbox metrics | `GET /sandboxes/{sandboxId}/metrics` | — | gap |
| Usage by label | `GET /usage?groupBy=label:<key>` | — | gap |
| Delete sandbox | `DELETE /sandboxes/{sandboxId}` | ✓ | `delete --confirm` with `X-Ascii-Confirm-Delete`; polls the deletion operation and confirms `GET` is 404 |

### Commands and processes

| Operation (OpenAPI) | Endpoint | Status | Where |
| --- | --- | --- | --- |
| Run a command | `POST /sandboxes/{sandboxId}/commands` | ✓ | `exec`, `exec --stream`, `stream`; tool loop uses `detached: true` + polling; `cwd`, `timeoutSeconds`, `env`, `stdin`, `user` supported by the client |
| Command status | `GET /sandboxes/{sandboxId}/commands/{processId}` | ✓ | `exec --status PID`, `attach --status`, tool loop polling with byte offsets |
| Attach to detached command | `GET /sandboxes/{sandboxId}/commands/{processId}/stream` | ✓ | `attach PID` (NDJSON frames) |
| Stop detached command | `DELETE /sandboxes/{sandboxId}/commands/{processId}` | ✓ | `kill PID`; tool loop timeout and `bloody computer cancel` |
| Command history | `GET /sandboxes/{sandboxId}/command-history` | ✓ | `logs [--all] [--mode] [--limit]`; follows `nextCursor` |
| Get command | `GET /sandboxes/{sandboxId}/command-history/{commandId}` | ~ | `logs --command ID` reads logs directly; no metadata-only view |
| Read command logs | `GET /sandboxes/{sandboxId}/command-history/{commandId}/logs` | ✓ | `logs --command ID [--stderr]` (paged by `nextOffset`) |
| List processes | `GET /sandboxes/{sandboxId}/processes` | ✓ | `ps` / `logs --processes` |

### Files and access

| Operation (OpenAPI) | Endpoint | Status | Where |
| --- | --- | --- | --- |
| Read a file | `GET /sandboxes/{sandboxId}/files` | ✓ | `files get`; tool `read_file` (UTF-8, ≤ 5 MiB server limit) |
| Write a file | `PUT /sandboxes/{sandboxId}/files` | ✓ | `files put`; tool `write_file` |
| Delete a file | `DELETE /sandboxes/{sandboxId}/files` | ✓ | `files rm [--recursive]` |
| List a directory | `GET /sandboxes/{sandboxId}/files/list` | ✓ | `files ls`; tool `list_files` |
| File info | `GET /sandboxes/{sandboxId}/files/info` | ✓ | `files info` |
| Search by name | `GET /sandboxes/{sandboxId}/files/search` | ✓ | `files search` |
| Find text | `GET /sandboxes/{sandboxId}/files/find` | ✓ | `files find` |
| Create folder | `POST /sandboxes/{sandboxId}/files/folder` | ✓ | `files mkdir` |
| Move / rename | `POST /sandboxes/{sandboxId}/files/move` | ✓ | `files mv` |
| Set permissions | `POST /sandboxes/{sandboxId}/files/permissions` | ✓ | `files chmod` |
| Replace text | `POST /sandboxes/{sandboxId}/files/replace` | ✓ | `files replace` |
| Upload URL | `POST /sandboxes/{sandboxId}/files/upload-url` | ✓ | `files url upload PATH` |
| Download URL | `POST /sandboxes/{sandboxId}/files/download-url` | ✓ | `files url download PATH` |
| Download artifact | `GET /sandboxes/{sandboxId}/artifacts` | — | gap (files above 5 MiB: use `files url download`) |
| Expose a port | `POST /sandboxes/{sandboxId}/host` | ✓ | `port open PORT [--public] [--localhost] [--title]` (user only) |
| List hosted ports | `GET /sandboxes/{sandboxId}/ports` | ✓ | `ports` |
| Stop hosting a port | `DELETE /sandboxes/{sandboxId}/ports/{port}` | ✓ | `port close PORT` |
| Desktop URL | `POST /sandboxes/{sandboxId}/desktop` | ✓ | `link desktop` (`?vnc=1`, polls while `provisioning`) |
| Browser URL | `POST /sandboxes/{sandboxId}/browser` | ✓ | `link browser` |
| Terminal (shell in browser) | `POST /sandboxes/{sandboxId}/terminal` | ✓ | `link terminal` (returns session, WebSocket URL and one-time ticket; no interactive TUI) |
| Get network policy | `GET /sandboxes/{sandboxId}/network` | ✓ | `network get` |
| Set network policy | `PUT /sandboxes/{sandboxId}/network` | ✓ | `network set --mode ... --inbound ...` |
| Add SSH key | `POST /sandboxes/{sandboxId}/sshkey` | — | gap |

### Snapshots, saved snapshots and deletion

| Operation (OpenAPI) | Endpoint | Status | Where |
| --- | --- | --- | --- |
| List sandbox snapshots | `GET /sandboxes/{sandboxId}/snapshots` | — | gap (automatic snapshot history) |
| Get latest snapshot | `GET /sandboxes/{sandboxId}/snapshots/latest` | — | gap |
| List / get / tree / compare / pull snapshots | `/snapshots...` | — | gap (use `boat snapshot pull`) |
| Delete snapshot / all sandbox snapshots | `DELETE /snapshots/{id}`, `DELETE /sandboxes/{id}/snapshots` | — | gap |
| List saved snapshots | `GET /saved-snapshots` | ✓ | `snapshot list` |
| Save a saved snapshot | `POST /saved-snapshots` | ✓ | `snapshot save NAME [--exact] [--no-wait]` |
| Get a saved snapshot | `GET /saved-snapshots/{name}` | ✓ | `snapshot show NAME`, save polling, `restore` |
| Delete a saved snapshot | `DELETE /saved-snapshots/{name}` | ✓ | `snapshot rm NAME` |
| Share codes | `/saved-snapshots/{name}/shares...` | — | gap |
| Deprecated named snapshots | `/named-snapshots...` | — | deprecated aliases; not used |
| Deletion operation | `GET /deletion-operations/{operationId}` | ✓ | `delete` polling |

### Other Boat groups

| Group | Status | Notes |
| --- | --- | --- |
| Account: `GET /me`, `GET /limits` | ~ | Sign-in and `price` / `setup` best-effort limits read; no account, org, API key, webhook, telemetry, spend, retention or key commands |
| AI credentials (`/credential-profiles`, `/ai-proxy`, `/ai-usage`, `/ai-access`, sign-in) | — | only read-only `bloody boat proxy` |
| Environments and repositories (`/environments`, `/repos`, `/secrets`) | — | config accepts an environment name at create/resume/fork only |
| Integrated agents (`/prompt`, `/events`, `/conversations`, `/steer`, `/interrupt`) | — | bots use bloodyagent's own model loop, not Boat's harnesses |

## Commands

All commands accept `--json` (one JSON object on standard output, errors as
`{"ok":false,"command":...,"error":{"message":...}}` and exit code 1),
`--api-url URL` and `--org ORG`.

```text
bloody computer status
bloody computer price [small|default|large|xlarge]
bloody computer setup [--confirm]
bloody computer start [--fresh]
bloody computer stop [--force] [--exact] [--wait]
bloody computer exec [--cwd DIR] [--timeout SECS] COMMAND...
bloody computer exec --stream [--cwd DIR] [--timeout SECS] COMMAND...
bloody computer stream [--cwd DIR] [--timeout SECS] COMMAND...
bloody computer attach [--stdout-offset N] [--stderr-offset N] PID
bloody computer exec --status PID
bloody computer kill PID
bloody computer cancel [AGENT]
bloody computer files ls [PATH]
bloody computer files get PATH [LOCAL] [--base64]
bloody computer files put LOCAL|- REMOTE
bloody computer files rm PATH [--recursive]
bloody computer files mkdir PATH [--mode 755]
bloody computer files mv SRC DST [--overwrite]
bloody computer files info PATH
bloody computer files chmod PATH MODE
bloody computer files replace PATTERN NEW PATH...
bloody computer files search PATH PATTERN
bloody computer files find PATH PATTERN [--regex]
bloody computer files url upload|download PATH [--ttl SECS]
bloody computer ports
bloody computer port open PORT [--public] [--localhost] [--title TITLE]
bloody computer port close PORT
bloody computer link desktop|vnc|browser|terminal
bloody computer snapshot save NAME [--exact] [--no-wait]
bloody computer snapshot list
bloody computer snapshot show NAME
bloody computer snapshot rm NAME
bloody computer fork [--name NAME] [--type TYPE] [--confirm]
bloody computer restore NAME [--type TYPE] [--confirm]
bloody computer resize TYPE --confirm
bloody computer config get [KEY]
bloody computer config set KEY VALUE [--stdin]
bloody computer network get
bloody computer network set [--mode open|deny|allow|environment] [--allow ENTRY]... [--inbound boat-only|open] [--https-allow ENTRY]...
bloody computer logs [--limit N] [--all] [--mode MODE]
bloody computer logs --command COMMAND_ID [--stderr]
bloody computer ps
bloody computer delete --confirm
bloody computer help
```

`exec` joins its arguments with spaces and runs them with the sandbox shell.
`--timeout` is 1–600 seconds for a waiting command (default 30). `stream`
sends `stream: true` and prints stdout/stderr as NDJSON frames arrive.
`attach` follows a detached command's stream. `start` uses the config's
`ttlSeconds` and `freshMachine` when `--fresh` is passed. `stop` waits for
`archived` with `--wait`.

### Pricing shown before setup

From `docs.boat.dev` (checked 2026-12-31): `small` $0.018/h (2 vCPU, 4 GB, 51
GB), `default` $0.036/h (4 vCPU, 8 GB, 51 GB), `large` $0.072/h (8 vCPU, 16 GB,
111 GB), `xlarge` $0.20/h (16 vCPU, 32 GB, 251 GB). Billing is per second while
the sandbox runs. Auto-stop defaults to 1 h. Saved snapshots: 10 included per
$20 of plan per seat (at least 10), each extra $0.0448/day. `setup`,
`resize`, `fork` and `restore` print the hourly price and the worst-case cost
for one auto-stop period before doing anything, and do nothing without
`--confirm`. `price --json` also includes a best-effort `GET /limits` summary
(`nextStartDollars`, `canStart`) when signed in.

## Shared computer for bots

When a sandbox id is recorded and `GET /sandboxes/{id}` reports `ready`,
`idle` or `running`, teammate turns (chat, handoff, routine, daemon) get a
bounded tool loop instead of a plain text completion:

| Tool | Arguments | Result |
| --- | --- | --- |
| `run_command` | `command`, optional `cwd` (relative) | exit code, stdout, stderr, duration. Runs detached and polls, so it can be cancelled or killed. |
| `read_file` | `path` | UTF-8 file text from the sandbox (paths under `/home/user` or `/tmp`, Boat enforced). |
| `write_file` | `path`, `content` | writes text (≤ 64 KiB) in the sandbox; returns bytes written. |
| `list_files` | optional `path` | names, types and sizes (≤ 100 entries). |

Limits per turn (constants in `computer.blood`): **8 tool steps**, **120 s
wall clock**, **12 KiB per tool result**, **48 KiB total tool results**,
**30 s default command timeout (60 s maximum)**, 64 KiB maximum `write_file`,
and a **64 KiB capture cap per command stream**. When the step or time budget
runs out the loop stops calling tools, makes one final model call without
tools asking for a summary, and records a `limit` event. When the output budget
runs out, remaining calls return a budget-exhausted error to the model.

Cancellation: `bloody computer cancel [AGENT]` writes a marker in
`<team home>/computer/cancel.json`; the loop checks it before every model call,
before and while polling a command, and stops the remote process with
`DELETE /commands/{processId}`. A cancel only applies to turns that started
before it was written. Ctrl-C on `bloody daemon` stops the local loop; the
remote process is left to its command timeout.

Locking: every command and file operation in the tool loop and `exec`,
`stream`, `attach` takes an exclusive OS file lock on
`<team home>/computer/exec.lock` (`lock_path_within`, 150 s). Bots therefore
interleave at tool-call boundaries, one writer at a time; a busy lock returns
"computer busy" to the model. `status --json` reports the holder from
`holder.json` (informational).

Stopped computer: if the sandbox is not running (auto-stopped, stopped, error
or vanished), the turn falls back to a plain text completion with no tools.
Starting it is a user action (`bloody computer start`).

Journal: every tool call appends an event with `kind: "computer"`, `agent`,
`parent` (job id), `key`/`tool` (tool name), `command` (sanitized, ≤ 500
bytes), `status` (`ok`, `error`, `timeout`, `cancelled`, `limit`), `text`
(one-line result summary), `description` (exit code and byte counts) and
`elapsed_ms`. `bloody replay` prints these records; replaying never runs a
command. Raw command output is not stored in the journal.

## JSON for the app's Computer panel

`bloody computer status --json` is the panel payload (always exit 0 unless the
arguments are invalid):

```json
{
  "ok": true,
  "command": "status",
  "configured": true,
  "signedIn": true,
  "credentialSource": "session",
  "apiUrl": "https://boat.dev/api/v1",
  "org": null,
  "state": "running",
  "sandbox": {
    "id": "bx_23456789", "name": "bloodyagent", "state": "ready",
    "type": "default", "ip": "203.0.113.10", "sshEndpoint": null,
    "archiveAfter": "2026-12-31T22:00:00Z", "createdAt": "2026-12-31T21:00:00Z",
    "stoppedAt": null, "error": null, "health": "ok", "healthReason": null,
    "desktopAvailable": true, "snapshotAvailable": true
  },
  "config": { "type": "default", "ttlSeconds": 3600, "noEnv": true,
              "network": { "mode": "open", "inbound": "boat-only" },
              "env": { "MY_KEY": "***" } },
  "price": { "type": "default", "label": "standard", "vcpu": 4, "memoryGB": 8,
             "diskGB": 51, "dollarsPerHour": 0.036, "display": "$0.036/h",
             "ttlSeconds": 3600, "estimatedMaxDollars": 0.036,
             "source": "docs.boat.dev" },
  "lock": { "held": false, "agent": null, "tool": null, "since": null },
  "cancel": { "pending": false, "agent": null, "at": null },
  "botTools": true,
  "message": "Shared computer is running."
}
```

`state` is one of `unconfigured`, `signedOut`, `authFailed`, `offline`,
`vanished`, `archived` (stopped), `provisioning`, `running` (`ready`, `idle`,
`running`), `error`. `sandbox` is `null` unless a live `GET` succeeded.
`botTools` is true only in `running`. `config.env` values are always `"***"`;
`config.files[].content` is `"***"` with `contentBytes`. Other commands return
`{"ok": true, "command": "<name>", ...}` with the same `sandbox` object,
`config` view and `price` where relevant.

## Tests and live check

`blood test` runs unit tests plus integration tests against a loopback fake
Boat server (`tests/fake_servers.py`, started on an ephemeral port by the
test): success, 401 auth failure, 429 with `Retry-After` retry, timeouts, a
lost create response (one sandbox created), pagination, stopped and vanished
machines, huge output, cancellation, injection text in output, and the tool
loop with a fake model server. `tests/fake_servers.py` is test-only Python and
is not part of the CLI build.

The live end-to-end test is a single command once `bloody boat login` has its
own Boat credential in this environment:

```sh
bloody computer live-test --confirm
```

It creates one `small` sandbox (`ttlSeconds: 600`), checks `status`, `exec`,
`files put/ls/get`, `logs`, `stop`/`start`, `snapshot save/list/show/rm`,
`port open/close`, `link desktop`, and `delete --confirm`, confirms `GET`
returns 404, and prints the price data it saw. It never runs in `blood test`.

## Known gaps and risks

- Sandbox operations marked `—` above (recover, share/unshare, usage/costs/
  metrics, automatic snapshot history and pull, snapshot shares, SSH keys,
  environments, AI credentials, integrated agents) are not in this client.
- No interactive shell over WebSocket: `link terminal` returns the documented
  browser-terminal session; `exec` and `attach` cover command streaming.
- `read_file`/`write_file`/`files get`/`put` are limited by Boat's JSON file
  API (5 MiB read; 256 KB create-time files). Larger transfers use
  `files url` or the official CLI.
- Auto-stop is Boat's TTL from start (pushed only by Boat's own agent prompts).
  A bot turn after auto-stop finds a stopped computer until the user runs
  `bloody computer start`.
- A lost `POST /commands` response is never retried (the command may have
  run); check `logs` or `ps` first. Create and fork are safe to retry through
  the persisted `Idempotency-Key`.
- The official CLI is the only live-tested tool until the owner signs in
  bloodyagent's own client; `docs/boat.md` transport assumptions apply
  (`/usr/bin/curl`, no custom CA).
