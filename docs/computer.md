# Shared computers: core model, providers, leases, permissions and CLI

Status: core implementation for the design in
[docs/design/computers.md](design/computers.md). Two other components build on
these types: `bloody node` (node provider, pairing, Tailscale) and the viewer
(live screen in the app). The core owns the computer model, the screen lease
engine, permissions, the Boat provider, the teammate tool loop and the CLI.

Sources checked on 2026-12-31: `docs.boat.dev` (`llms.txt`, `api/v1.md`), the
OpenAPI file `https://docs.boat.dev/openapi/boat-v1.yaml`, the endpoint
reference pages, `boat --help` and subcommand help, and the Cua Driver docs
(`trycua/cua`, referenced by Boat's Computer use page). No endpoint or field
below is guessed.

## Objects

| Object | Where it lives | What it is |
| --- | --- | --- |
| Computer | `<team home>/computers.json` entry + `<team home>/computers/<id>/` | A machine bots can use. `kind`: `boat` (cloud sandbox), `node` (a machine running `bloody node`), `mac` (this Mac, existing supervised Control). |
| Shared default | `registry.shared` | Exactly one computer is the workspace computer. Bots assigned `"shared"` use it. |
| Own computer | any other registry entry | Extra computers for one bot, up to `cap` (default 3). To move the shared marker: `bloody computer setup ID --shared` or `bloody computer assign`. |
| Assignment | `registry.assign[bot]` | `"shared"` (default when unset) or a computer id. `comp_bot_computer_id(reg, bot)` resolves it. |
| Grant | `registry.grants["<bot>/<computer>"]` | The bot's permission level on that computer (`off`, `watch`, `ask`, `rules`, `full`). Default: `full` on Boat, `ask` on node and mac. |
| Workspace policy | `registry.policy` | Ceiling for every bot (`off`, `watch`, `ask`, `rules`, `full`; default `full`). |
| Rule | `registry.rules[]` | Exact simple command rule: `{bot, computer, program, args[], directOnly}`. |
| Screen lease | `<team home>/computers/<id>/lease.json` | Right to drive the screen for a while. One per computer. |
| Approval | journal request event + decision | Binds one exact action (`computer`, `tool`, `action_hash`). |
| Journal event | `<team home>/events.jsonl` | `kind: "tool"` for tool calls (stable id `computer/<name>`, `source`, `status`, `action_hash`, `fence`; see [tools.md](tools.md)), `kind: "lease"` for lease changes, `kind: "request"` / `approve` / `deny` for approvals. |

Storage (all private, mode 0600, under the workspace home from
[teammates.md](teammates.md)):

```text
computers.json                      registry (computers, shared, cap, assignments, grants, rules, policy, dailyDollars)
computers/stop.json                 Stop everything marker {ns, at, epoch}
computers/<id>/config.json          Boat creation/config (CompConfig, see below)
computers/<id>/state.json           Boat sandbox id, workspace, last observed state
computers/<id>/pending-create.json  Idempotency-Key + exact create body saved before POST /sandboxes
computers/<id>/cancel.json          per-computer cancel marker {agent, ns, at}
computers/<id>/lease.json           LeaseState
computers/<id>/spend.json           cached cost-today per sandbox (documented usage endpoint)
```

### Registry JSON

```json
{
  "version": 1, "cap": 3, "shared": "boat",
  "policy": "full", "dailyDollars": "1.00",
  "computers": [
    {"id": "boat", "kind": "boat", "name": "Shared Boat", "createdAt": 1767225600},
    {"id": "node-mac", "kind": "node", "name": "Preetham's MacBook Air", "createdAt": 1767225700}
  ],
  "assign": {"ivy": "node-mac"},
  "grants": {"ivy/boat": "watch"},
  "rules": [{"bot": "ivy", "computer": "boat", "program": "pytest", "args": ["-q", "tests"], "directOnly": true}]
}
```

Computer ids are `[a-z0-9][a-z0-9_-]{0,31}` and cannot be `shared`. Unknown
registry keys, unknown kinds, duplicate ids and dangling `shared` are refused.

## Tool registry

Every tool a bot can use goes through the tool registry in `tools.blood` (see
[tools.md](tools.md)): `ToolDef` (stable id `source/name`, source, title,
description, input schema, fingerprint, level), per-bot grants by source,
`tools_check` as the one permission check, fingerprint-bound exact-action
approvals, bounded `ToolResult`s, `tools_journal` (`kind: "tool"`). The shared
computer is the built-in `computer` source (`tools_computer_source()`); MCP,
connectors, Monid and skills register their own sources through
`tools_register_source`. The tool loop enforces a per-turn narrowing hook:
`Turn.allowed_tool_ids` (empty = no narrowing). When non-empty,
`comp_agent_tools_offered` hides every computer tool whose registry id
(`computer/<name>`) is not listed, and each call the model names is checked
again before leases, approvals, Full access or the provider. A hidden tool
the model names anyway is refused with a `computer/turn` `denied` journal
event and nothing runs. Narrowing only intersects: it never adds a tool and
never bypasses a permission check. The harness computes the list (for skills,
`skill_narrow_tools` over the ids of `comp_agent_tools()`); Full access does
not widen it.

## Provider interface

`computers.blood` defines the provider-neutral values (`ProviderCaps`,
`ProviderStatus`, `ScreenShot`, `ViewerSession`, `ScreenAction`,
`ScreenResult`, `CostSample`). `computer_provider.blood` dispatches on
`computer.kind`; Boat is implemented, node and mac branches are marked and
return `provider_unavailable` until NODE / VIEWER fill them in:

```blood
struct ProviderRef { home: str, computer: ComputerEntry, api_url: str, org: str }

fn comp_provider_caps(kind: str) -> ProviderCaps                         // commands, files, screen, viewer, cost
fn comp_provider_status(ref: ProviderRef) -> ProviderStatus             // state: running/stopped/starting/stopping/error/vanished/not_setup/signedOut/authFailed/offline/unavailable
fn comp_provider_require_running(ref: ProviderRef) -> ProviderStatus
fn comp_provider_exec(ref, agent, command, cwd, timeout_ms, capture_bytes, deadline_ns, cancel_from_ns) -> CompRunOutcome
fn comp_provider_read_file(ref, path, encoding) -> CompFileRead
fn comp_provider_write_file(ref, path, content, encoding) -> CompFileWrite   // atomic: temp sibling + rename
fn comp_provider_list_files(ref, path) -> CompFileList
fn comp_provider_mkdir(ref, path) -> str
fn comp_provider_viewer(ref, kind) -> ViewerSession                      // kind "desktop" (vnc=1) or "browser"; secret URL
fn comp_provider_screenshot(ref, agent) -> ScreenShot                   // PNG base64, memory only
fn comp_provider_input(ref, action: ScreenAction) -> ScreenResult        // click, type_text, press_key, scroll
fn comp_provider_cost_today(ref, day_start_epoch) -> CostSample          // documented usage endpoint
```

The node provider (NODE) implements these branches for paired nodes; the
existing supervised Mac Control (VIEWER/desktop) can implement the mac branch.
`comp_provider_policy(kind)` returns the provider's own ceiling (node local
policy / OS permission), defaulting to `ask` for node and mac and `full` for
Boat. Boat answers 403 `inbound_closed` for viewer routes while the sandbox
inbound is `boat-only`; `comp_viewer_failure` maps that to a clear message and
says how to open inbound.

## Leases (`computer_lease.blood`, pure; persistence in `computer_lease_store.blood`)

Only the screen is leased. Terminal and file work run in parallel across bots
(each bot gets `/home/user/agents/<bot>`; file writes are atomic). Lease state:

```json
{"fence": 4, "holder": "ivy", "reason": "screen click", "startedMs": 0, "expiresMs": 300000,
 "lastActiveMs": 0, "renewedMs": 0, "person": false, "personSinceMs": 0,
 "paused": ["atlas"], "needsScreenshot": false, "queue": [{"bot": "scout", "reason": "...", "sinceMs": 0}]}
```

Events applied by `lease_apply(state, event, now_ms) -> LeaseStep`: `Request`,
`Renew`, `Input`, `Screenshot`, `Release`, `Tick`, `PersonTake`,
`PersonHandBack`, `StopEverything`. A step returns the new state, whether it
was accepted, a code and journal-ready notes.

Rules implemented and tested:

- **One holder.** `holder == ""` or a bot name; `person == true` implies no bot
  holder. A person and a bot can never hold at once.
- **Fencing.** Every grant and every person takeover increments `fence`; an
  input is accepted only with `fence == state.fence`, `holder == bot`,
  `person == false`, before `expiresMs` and with `needsScreenshot == false`.
  Any lower number is rejected (`stale_fence` / `not_holder`); a person
  takeover or Stop everything also bumps the number so in-flight inputs die.
- **Length.** 5 minutes (`LEASE_MS`), renewed by `Renew` or accepted `Input`
  (and `Screenshot`) while the bot acts.
- **Waiting.** `Request` queues FIFO (`LEASE_QUEUE_MAX` 16). With someone
  waiting: at most 30 minutes per hold (`LEASE_MAX_HOLD_WAITING_MS`, enforced
  at once when a waiter appears after 30 minutes), and released after 60 s
  with no holder action (`LEASE_IDLE_WAITING_MS`). The next waiter is granted
  with the next fencing number.
- **A person always wins.** `PersonTake` sets `person`, revokes the holder,
  bumps `fence`, pauses the revoked bot and keeps the queue. Time passing
  changes nothing while the person holds control; the paused bot cannot
  request, receive the screen, or send input.
- **Hand back.** `PersonHandBack { bot }` clears `person`, un-pauses the bot
  (all paused bots when `bot` is empty), grants the handed-back bot a fresh
  lease (`fence + 1`, `needsScreenshot = true`; other waiters keep their
  order behind it). The first accepted `Screenshot` from that bot with the new
  fence clears `needsScreenshot`; `Input` before that is rejected
  (`needs_screenshot`).
- **Crash / restart.** Leases live in `lease.json`. A crashed bot stops
  renewing, so its lease expires in at most 5 minutes and the queue moves on.
- **Stop everything.** `StopEverything` revokes the holder, clears queue,
  pauses, person control and needs-screenshot, and bumps `fence`.
- **Journal.** `comp_lease_dispatch(home, computer_id, event, now_ms)` applies
  the event under `lease.lock`, saves `lease.json`, then appends `kind:
  "lease"` events (`agent`, `computer`, `tool: "lease"`, `status` = granted /
  queued / renewed / released / expired / idle_released / max_hold / revoked /
  taken / handed_back / screenshot / input / rejected / stopped, `fence`,
  `text`). `bloody replay` therefore explains who was driving.

Tests in `computer_lease.blood` cover FIFO, stale numbers, expiry, renewal,
the 30-minute cap, idle release, person takeover, hand-back with fresh
screenshot, queue priority, Stop everything, and two property-style random
tests: 40 seeds x 120 random events assert invariants after every step (one
holder, valid queue, monotonic fence, stale numbers rejected, person wins);
a 9000-step fairness run asserts every bot gets turns, wait is bounded by two
30-minute caps and holds are within 2x of each other.

## Permissions (`computer_perms.blood`, pure)

Levels: `off` < `watch` < `ask` < `rules` < `full`.
`perm_evaluate(PermContext, bot, computer, tool, command) -> PermDecision`
returns `allow`, `ask` or `deny`:

- `ceiling = strictest(workspace policy, bot's grant for that computer, provider policy)`.
- `off`: deny everything. `watch`: allow `screenshot`, `read_file`,
  `list_files`; deny every mutating tool. `full`: allow every tool.
- `ask`: ask for every tool call. `rules`: allow `run_command` only when one
  saved rule matches the exact simple command; everything else asks.
- Rules: `{bot (or "*"), computer, program, args[], directOnly}`. The command
  must tokenize as one simple command (tokens of `[A-Za-z0-9._/:@=+,%-]`
  separated by single spaces; no quotes, `$`, backticks, `;`, `|`, `&`, `>`,
  `<`, globs or newlines) and equal `[program] + args`. Shells, interpreters,
  browsers, wrappers (`sh`, `bash`, `zsh`, `python*`, `node`, `ruby`, `perl`,
  `awk`, `sed`, `xargs`, `sudo`, `env`, `timeout`, `docker`, `ssh`, `make`,
  `cua-driver`, Chrome/Chromium/Firefox, ...) can never be a rule.
- `directOnly` rules do not apply to work that is not a direct user chat
  request (routines, handoffs, queued/external jobs). Indirect work never has
  more rights than the bot.
- Approvals (`ask`): bound to one exact action via
  `comp_action_hash(computer, tool, subject, extra)` = FNV-1a 64 hex over
  computer + tool + command/path + folder + content hash/coordinates + lease
  fence. The journal request stores `computer`, `tool`, `action_hash`,
  `description` (canonical action) and `text`; the approve/deny decision
  copies those fields (see `Book.change` in `teammates.blood`). The loop
  re-evaluates permission and requires the decision to match all three: any
  change voids it. Requests are the existing `bloody approve ID` /
  `bloody deny ID` / `/approve ID` / `/deny ID` flow (5-minute window).
- Always a person, never a tool: create, resize, delete, spend, open a port,
  join a network, add a secret, change any policy, pair a device. The model
  only sees the nine tools `run_command`, `read_file`, `write_file`,
  `list_files`, `screenshot`, `click`, `type_text`, `press_key`, `scroll`.

## Full access (no prompts)

One switch per bot or for the whole workspace, **off by default**, stored in
`<team home>/access.json` (private 0600): a workspace grant and per-bot grants
with `full`, `until` (`hour`, `quit` or `off`), `expiresAt`, `runId`,
`includeOthers` and per-bot limit overrides. `hour` lasts 3600 s from when it
was turned on; `quit` is bound to the current run id (`BLOODYAGENT_RUN_ID`, or
`<team home>/run-id`, which a long-running `bloody daemon` writes at start and
the next run overwrites, so old grants stop matching); `off` lasts until
turned off. `includeOthers` is off by default: work from `outside` (posted,
external, not person/routine/handoff) keeps the normal level unless a person
ticks it.

**One function decides the level:**
`access_effective(state, reg, bot, origin, normal_level, provider_allows_full,
now, run_id) -> AccessEffective`. Every source calls it. It returns Full only
when the grant is active for that bot or workspace, the provider allows full
(`boat` and `mac` yes; node hook defaults no), `normal_level` is not `off`
(Off always stays Off) and the origin is `person`, `routine` or `handoff` (or
`outside` with `includeOthers`). Otherwise it returns `normal_level`.

- **Nothing asks.** When the effective level is Full, the computer tool loop
  creates no approval request and does not wait for one, and Mac Control
  (`session.blood`, `policy.blood`, `state.blood`) skips confirmation waits.
  Mouse/keyboard takeover, Stop everything and the screen lease rules are
  unchanged: a person always wins, and a bot still cannot drive the screen
  while a person has control.
- **Limits stop instead of asking.** Daily spend (integer micro-dollars from
  the documented usage endpoint since 00:00 UTC), per-call price
  (`access_call_price_reason`; unknown price with a call limit set stops),
  number of computers (`access_action_allowed`), steps per turn, turn seconds
  and output bytes per turn. Defaults: daily `$1.00` (mirrors registry
  `dailyDollars`), 3 computers, 8 steps, 120 s, 49,152 bytes; per-call price
  has no limit by default. A person can set any limit to `off`/`none`. When a
  limit is hit the bot is told and the turn stops or carries on with other
  work; it is never turned into an approval prompt.
- **Journal.** Tool calls and Mac Control actions taken while full access was
  effective carry `fullAccess: true` in their journal event; denials and
  ordinary calls do not. Limits and cancellations are journaled as
  `computer/turn` events (`limit`, `cancelled`, `denied`).
- **Direct local CLI only.** `bloody access status|full|off|limits [--json]`
  is the only way to change it; no bot tool can call it. Turning on needs the
  named scope, duration and `--confirm` (without `--confirm` it prints a
  preview with `confirmed:false, enabled:false` and changes nothing). Turning
  off works without `--confirm` and takes effect before the next action: the
  loop reloads `access.json` before every turn and again before every tool
  call. Full access cannot turn itself on, raise limits, change policy, pair a
  device or reach an ungranted source.
- **Always a person:** create, resize, delete, spend, open a port, join a
  network, add a secret, change any policy, pair a device. The CLI commands
  for these remain person-only, and model/page/file text never reaches them.
- **Works with the tool registry:** full access removes prompts, but
  `Turn.allowed_tool_ids` narrowing (skills `allowed-tools`) and the tool
  registry grants still apply; full access never adds a tool.

## Boat provider and configuration

Boat creation defaults to **none of the account's secrets and no ability to
act on the Boat account**: the exact documented field is `noEnv: true`
(`CreateSandboxRequest.noEnv`; equivalent to `boat new --no-env`), with
`keepFiles: false`. Safe config defaults: `type: "default"` (standard: 4 vCPU,
8 GB RAM, 51 GB disk, $0.036/h), `ttlSeconds: 3600` (auto-stop), `snapshots:
true`, `monitoring: true`, network outbound `open` (shown plainly: Boat limits
need a higher plan) and inbound `boat-only` (code inside cannot open a public
port). Every documented `CreateSandboxRequest` field is in `CompConfig`
(`computer_config.blood`): `type`, `ttlSeconds`, `labels`, `env`,
`environment`, `noEnv`, `keepFiles`, `ci`, `snapshots`, `monitoring`,
`network` (`mode`, `allow`, `inbound`, `inboundAllow`, `httpsAllow`),
`setupScript`, `name`, `visibility`, `hostedPorts`, `files`, `org`, `from`,
`requireDiskRetention`, `failFast`. Not configurable: `count` (one sandbox
per computer) and legacy `teamId`. Boat has no `image`, `region` or
independent `storage` field: every sandbox uses Boat's Ubuntu image, there is
no region selector, and disk size is fixed by `type` (51 / 51 / 111 / 251 GB).

### Cost and daily spend limit

Documented data only: `GET /limits` (`overagePrices.vmHourDollars`, start
limits, `nextStartDollars`), `GET /sandboxes/{id}/usage?since=<today 00:00 UTC>`
(`dollars`, `seconds`, `running`; up to six decimals), and the documented list
prices (small $0.018/h, default $0.036/h, large $0.072/h, xlarge $0.20/h;
saved snapshots 10 included per $20 of plan per seat, $0.0448/day each extra).
Cost today is the sum over the workspace's Boat sandboxes of usage `dollars`
since today 00:00 UTC, cached in `computers/<id>/spend.json`. Money is integer
micro-dollars; no floating point. `dailyDollars` (default `1.00`, `off`
disables) is a hard local limit: setup/start/fork/restore/resize refuse when
`spentToday + worst-case run cost > limit`; the tool loop stops work when the
limit is reached, tells the bot why, and records a `limit` journal event.

### Screen access (Boat)

- **Viewer session.** `POST /sandboxes/{id}/desktop?vnc=1` and `POST
  /sandboxes/{id}/browser` return a secret-bearing URL (WebRTC stream; one
  shared 1920x1080 virtual display). `comp_provider_viewer` creates it on
  demand. URLs live in memory only, are redacted everywhere, never in the
  journal, and never in `--json` unless the app passes `--secret-pipe PATH`
  (documented as a private pipe) to `bloody computer view`.
- **Inbound `boat-only` turns the viewer off.** Verified live on Boat
  (2027-01-01): with the default `inbound: "boat-only"`, `POST /desktop?vnc=1`
  answers 403 `inbound_closed` ("the desktop is off"); the docs say the
  desktop, SSH, editors and port forwards stop under `boat-only` (an outside
  API key can still `POST /host`). The default config stays `boat-only`
  because code in the sandbox must not publish ports. `bloody computer view`
  fails with an explanation; to watch live a person runs `bloody computer
  network set --inbound open` (and may set `network.inbound=open` in config
  for new sandboxes). Screenshots and input through the Cua Driver inside the
  sandbox keep working under `boat-only`. `live-test --confirm` opens inbound
  only on its throwaway test sandbox for the viewer check.
- **Screenshot.** Boat preinstalls Cua Driver 0.23.2 at
  `/opt/ascii/cua-driver/cua-driver`, which talks to its daemon on
  `/run/ascii-cua/driver.sock`. The live Linux tool schema accepts only
  `session` (and `screenshot_out_file`) for `get_desktop_state`: we call
  `cua-driver call get_desktop_state '{"session":"bloody"}' --raw --compact --socket /run/ascii-cua/driver.sock`
  inside the sandbox through `POST /commands`. Live output is a flat JSON
  object (`screenshot_png_b64`, `screenshot_width/height`, `screen_width/height`,
  `display`, `platform`, `scale_factor`); the parser also accepts the older
  MCP `content[]`/`structuredContent` shape. The PNG arrives as base64 on
  stdout; in the live check it was 1920x1080. No file is written in the
  sandbox, on the Mac, or in the journal; a screenshot taken while a person
  has control is refused before this call and never reaches a model.
- **Input.** `cua-driver call click|type_text|press_key|scroll` with desktop
  scope (`{"scope":"desktop", ...}`) inside the sandbox; these field names are
  in the live 0.23.2 schemas. Every input first passes the lease engine with
  the bot's fencing number; only an accepted `Input` reaches the provider. A
  live successful input returns flat `{delivery, effect, route}`; argument
  errors come back as plain text or `{code, detail}` with exit 0 and are
  treated as failures with the tool's own message.
- **Second virtual display.** Not documented for Boat: one desktop stream per
  sandbox (1920x1080), `POST /desktop` and `/browser` return that single
  stream. Cua Driver's `agent_display` (extra virtual display) is documented
  for macOS only; the Linux tools in Boat's sandbox do not create displays.
  Open question stays open: one screen per Boat machine; use one computer (or
  fork) per parallel GUI task.

## CLI (all commands accept `--json`)

All commands are in `computer_cli.blood`, `computer_files_cli.blood` and
`access_cli.blood`; `--json`, `--api-url`, `--org` and `--computer ID` are
accepted by every `computer` command (`--json` and the global flags by
`access`). `bloody computer help` prints the same list:

- Core: `list`, `status` (the JSON the Computer panel reads), `price`, `help`.
- Lifecycle: `setup [ID] [--shared] ... --confirm`, `start --confirm`,
  `stop`, `delete --confirm`, `fork`, `restore`, `resize`, `assign`.
- Screen and access: `lease status`, `take`, `hand-back [BOT]`, `cancel
  [AGENT]`, `stop-everything`, `view [--kind desktop|browser] [--secret-pipe
  PATH]`, `screenshot [--out FILE.png]`, `limits`.
- Permissions and config: `permission list | set BOT COMPUTER LEVEL | policy
  LEVEL`, `rule list | add ... | remove ...`, `config get | set`.
- Shell and files: `exec`, `stream`, `attach`, `kill`, `logs`, `ps`, `files
  ls | get | put | mv | cp | rm | mkdir`, `ports`, `port open | close`, `link`.
- Snapshots and network: `snapshot save | list | show | rm | restore`,
  `network get | set [--mode ...] [--inbound ...] ...`.
- Live check: `bloody computer live-test --confirm [--snapshots] [--json]`
  (one small sandbox, ttl 600, opens inbound for the viewer check, deletes it
  and confirms GET 404; `--confirm` is required or it only previews).
- Full access: `bloody access status | full (--bot NAME | --workspace)
  --until 1h|quit|off [--include-others] --confirm | off (--bot NAME |
  --workspace) | limits ...`.

User-only commands (never tools): `setup`, `start`, `fork`, `restore`,
`resize`, `delete`, `snapshot`, `port open`, `link`, `view`, `assign`,
`permission`, `rule`, `limits`, `stop-everything`, every `access` command
except `status`, every `config` change, and `live-test`.

## Verification

`blood test` (155 tests in the root package, plus voice, desktop, ui and
benchmarks) covers the pure lease and permission engines, money, full access,
the tool registry, and integration against a loopback fake Boat server and
fake model server in `tests/fake_servers.py` (ephemeral ports, started per
test): success, 401, 429 with `Retry-After`, timeouts, a lost create response
(one sandbox created), pagination, stopped/vanished machines, huge output,
cancel/stop-everything mid-command (forked writer), injection text in output,
approval binding, per-bot folders, atomic writes, the tool loop with
screenshots, screen leases (person pause, hand-back needing a fresh
screenshot, fenced input), CLI JSON/secret-pipe redaction, `live-test
--confirm` against the fake, and the skill `allowed-tools` narrowing hook
(offered tools filtered; a hidden call refused even under Full access).

Not covered by tests here (gaps, owned elsewhere or open):

- `node`/`mac` provider branches return `provider_unavailable` until NODE and
  the viewer/Mac Control integration fill them in; this branch implements
  Boat. The full-access hook in Mac Control was tested in unit tests only.
- Per-call price limit (`access_call_price_reason`) has no priced tool on
  this branch (Monid is elsewhere); daily spend, steps, time, output and
  computers are enforced in the loop/CLI.
- Live Boat viewer needs inbound opened (see Screen access); the default
  stays `boat-only`.
- `bloody computer live-test --confirm` was exercised end to end against the
  fake server, not live: this workspace has no Boat credential of its own.

### Live check (official `boat` CLI, 2027-01-01)

- Created exactly one sandbox with `boat new --type small --ttl 600 --no-env
  --network open --inbound boat-only ...`: `bx_af6vthan`, ready in about a
  second, `noEnv`; `boat exec` returned `live-ok / Linux / user`.
  `cua-driver` 0.23.2 and `/run/ascii-cua/driver.sock` were present.
- `get_desktop_state '{"session":"bloody"}' --raw --compact` returned a PNG
  (1920x1080, 25,320 base64 chars); `click` and `type_text` with
  `{"scope":"desktop",...}` returned `{"delivery":{"mode":"not_applicable"},
  "effect":"unverifiable","route":"global_input"}`. Passing
  `max_image_dimension` (our earlier code) was rejected live; the client now
  sends only `session` and reads the flat result.
- `boat desktop` under `inbound: boat-only` returned 403 `inbound_closed`;
  after `boat network set bx_af6vthan --inbound open`, one
  `boat desktop --json` call returned an HTTPS stream URL (212 chars, secret
  not printed or stored).
- Deleted with `boat delete --yes --json`; deletion operation
  `bdop_9739e4e20c8741c5a29248789bef1283` reached `completed`; `boat list
  --json` is empty and `boat info bx_af6vthan --json` returns 404.
- Final usage: 56 s and **$0.00056** (small, 0.5 multiplier); the sandbox
  lived about two minutes. No leftover sandbox.
- This client's own live command `bloody computer live-test --confirm`
  remains to be run once `bloody boat login` (or `BOAT_API_KEY`) gives this
  client its own credential.
