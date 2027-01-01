# Personal teammates

A local workspace belongs to one trusted operating-system user. Use a separate account and data directory per person. Names separate context within the workspace. They do not provide tenant isolation.
`agent add NAME ROLE [DESCRIPTION]` creates a teammate. `agent edit NAME NEW_NAME ROLE DESCRIPTION`
updates its role and description and, when the name changes, moves its notes, routines, queued
handoffs and history to the new name. Names stay unique lowercase slugs and `shared` is reserved.
Renaming closes any pending approval request for the old bot name so it cannot be granted under
the new name; editing a bot in place keeps only its own request. `agent list` includes the
description, last message preview and time for the chat window.

Every teammate has a deterministic mascot drawn from its permanent bot id (the id of the event that
first created it), never from its name, so renaming or editing keeps the same face. `agent look NAME CODE`
pins any subset of body, colour, eyes, detail and finish with one short code such as `1-492*1`
(`*` leaves that part to the seed; `auto` resets). The catalogue has 8 bodies, 10 liquids, 6 eye
characters, 8 caps and 4 metal finishes (15,360 looks). Within a workspace, new bots avoid repeating
another bot's body silhouette until all 8 bodies are used and never share a complete look. Seed 0
is the crimson Classic atlas drop. `bloody agent mascot NAME` prints the look card; with `--svg` it
prints the same generator's static SVG (`--size`, `--state`, `--phase`, `--theme light|dark`,
`--style a|b|c` and `--look` optional). The window-free renderer, its cache and part-picker
thumbnails are documented in [mascots.md](mascots.md); the independent `mascot` and `mascot_cg`
packages serve the UI2 app without touching the old AppKit editor. Mascot states come only from
journal and app state: idle, working, waiting for approval, done, error and asleep after 15 minutes
without activity. Motion stops when the window is hidden or minimised, when the app is in the
background, and when Reduce Motion is on.

```sh
bloody agent look ivy 1-492*1
bloody agent mascot ivy --svg --size 256 --style a > ivy.svg
bloody agent mascot ivy --svg --state waiting --phase 2 --theme dark --style c > ivy-waiting.svg
```

Approvals are never triggered by text. Only a direct user command (`bloody approve ID` or `/approve ID`
typed in the requesting bot's own chat) can approve an open one-time request within its five-minute
window; the parser checks the request id, kind, expiry and chat owner, and the request is removed on
use. Model replies, handoff bodies and routine prompts are stored and displayed as inert text; they
never enter the command parser, so writing `/approve ID` there does nothing.

## Start a conversation

Open the speech-bubble button in the macOS notch, or run `bloody chat atlas "What should we work on?"`. The default teammate is atlas. The plus button creates a named teammate and assigns its role. The chat window works without a mic. It reads the latest 100 activity entries for the selected teammate. Use refresh to see asynchronous results.

```sh
bloody agent add ivy 'Design reviewer' 'Reviews interface drafts'
bloody agent edit ivy ivy2 'Design lead' 'Reviews interfaces and copy'
bloody memory set ivy style 'Prefer concrete examples'
bloody memory set shared project 'We are building a field guide'
bloody chat ivy 'Suggest three section titles'
bloody chat atlas '@ivy Which title is the clearest?'
bloody history ivy
```

Start a message with `@ivy` to address Ivy. Only the text of that request crosses over. Ivy receives her own context and the workspace's shared notes. The originating conversation can show the reply. The provider gets the current role, bounded notes, up to 12 recent messages and the new request. Set the same memory key to replace its value. `memory forget NAME KEY` removes it from active memory. It does not erase historical events, previous replies or copies sent to a provider.

Type `/help` in the app for local commands. For example, `/remember tone direct`, `/share deadline Friday`, `/memory`, `/forget tone` and `/unshare deadline`. The chat parser only acts on direct input. Text from a model, a handoff, a routine or a saved note cannot approve an operation.

## Give a teammate a Mac task

1. In chat, enter `/computer Find the sample ID on the next page and tell me the elevation`.
2. Review the request and type `/approve 7` with the actual number, or `/deny 7`. Approval expires after five minutes.
3. Bring the intended document to the front. Start a new Control session with Control–Option–Space within 60 seconds. Only the most recent grant can be claimed. Practice never consumes a grant.
4. The app observes the main display when authorized. Model clicks show a ring at the proposed location. Check each sensitive step before confirming it. A click, typing or key approval expires in 15 seconds. Move the mouse or type to take over.

The daemon never controls the Mac. Approvals authorize starting a supervised task, and do not pre-approve subsequent actions. A single task links its teammate to that listening session. To link future sessions, type `/voice` or run `bloody agent use ivy`. Use `/unlink` or `bloody agent unlink` to disconnect future sessions. Linked sessions save model results and activity locally. Regular unlinked voice sessions do not persist transcripts to this journal.

## Queue work and schedule routines

```sh
bloody post ivy 'Suggest a better title'
bloody handoff atlas ivy 'Check whether the proposed title fits'
bloody routine every weekly ivy 604800 'Summarize recent decisions'
bloody routine on review ivy draft 'List outstanding design questions'
bloody emit draft
bloody pending
bloody daemon --once
bloody daemon
```

The foreground daemon checks due work once per second when idle. It starts no network listener. Stop it with Ctrl-C. `--once` checks due routines and handles at most one job. Intervals start when the routine is saved. Missed intervals coalesce into one job. The minimum interval is 60 seconds. `emit` is an explicit local event, with no background access to mail or other accounts. Routines and handoffs use the configured API provider and can incur charges. They generate text. They cannot grant permissions or run input commands. Use `routine list` and `routine remove weekly` to manage them.

## Inference

The default uses the provider described in the [README](../README.md). OpenCode Go is opt-in. You can also ask a separately installed, signed-in vendor CLI for a single foreground text response.

```sh
bloody ask codex ivy 'Refine this brief'
bloody ask grok ivy 'Suggest a concise alternative'
```

These commands run the official local CLI in a fresh temporary directory and send context over stdin. They request restricted execution and no subagents. The CLI owns authentication, billing and any local policy. An installed CLI does not guarantee a subscription entitlement. No login token is extracted. Only use this feature with a trusted installation and your own account. An unsupported CLI or failed login returns an error without falling through to a paid API. The adapters were tested with local substitutes, without spending either subscription. They are separate from desktop vision and scheduled inference.

For Claude, configure the supported Anthropic API adapter. The app does not collect Claude.ai logins or forward consumer OAuth tokens. See [Anthropic's guidance](https://code.claude.com/docs/en/legal-and-compliance) and [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive).

## Storage and recovery

The workspace defaults to `~/Library/Application Support/bloodyagent/team` on macOS and `~/.bloodyagent` on Linux. Set `BLOODYAGENT_HOME` to a dedicated private directory to move it. POSIX directories must be mode 0700. The append-only `events.jsonl` is plaintext, created with mode 0600. Keep secrets out of chat and memory. Restrict backups like the original directory.

`bloody replay` writes the event log as JSON Lines. It includes sequence numbers, times, job references, approvals and measured provider durations. It never reissues external actions. A file lock serializes updates. A worker persists a claim before making a request and releases the lock during inference. After a crash, review unmatched claims and requeue manually if appropriate. A truncated tail or invalid sequence stops replay. Preserve the file before repairing a partial last line. Cold startup replays the local log. The daemon and linked control sessions read new bytes incrementally.

## Self-hosting

```sh
make container
docker volume create bloodyagent-data
docker run --rm -v bloodyagent-data:/data bloodyagent:local agent list
docker run --rm -v bloodyagent-data:/data --env-file /absolute/private/provider.env bloodyagent:local daemon
```

Use the same volume for commands against that workspace. Supply the provider variables from the README through a protected environment file outside the repo. Docker administrators can inspect process environments. Never mount a login directory or the Docker socket into an untrusted sandbox.

The image runs a non-root Linux binary with curl and its runtime libraries. The CLI and daemon share one executable. The native Mac bundle adds an AppKit process, audio and desktop helpers, and optionally Hex. [Boat](boat.md) currently supports account discovery, authentication, inspecting existing sandboxes and checking proxy status. It does not run these jobs on a remote desktop.
