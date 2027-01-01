# Teammates

Source: https://bloodyagent.com/docs/teammates
All pages: https://bloodyagent.com/llms.txt

> Give a named teammate its own role, notes and queued work.

A local workspace belongs to one operating-system user. Use a separate account and data directory per person. Names separate context; they do not isolate tenants.

## Add a teammate

```sh
bloody agent add ivy 'Design reviewer'
bloody memory set ivy style 'Prefer concrete examples'
bloody memory set shared project 'We are building a field guide'
bloody chat ivy 'Suggest three section titles'
```

The default teammate is atlas. `bloody agent list` shows them. In the Mac app, the speech-bubble button opens chat without a microphone, and the plus button creates a teammate.

## Simple and advanced

The window opens in simple mode: your bots, one chat and approval cards. Press **Command–E**, or use the button at the top right, for advanced mode. It adds panels for memory, routines, approvals, activity, handoffs and the model in use. The app remembers your choice.

Click a bot's name to change its name, role or description. Renaming a bot cancels its pending approvals.

## How notes travel

Address someone with `@name`:

```sh
bloody chat atlas '@ivy Which title is the clearest?'
```

Only the text of that request crosses to Ivy. Ivy receives her role, her own notes, the workspace's shared notes, up to 12 recent messages from her own conversation and the new request. The originating conversation can show her reply. Another teammate's private notes do not cross.

Shared notes cross both ways. `memory set` with the same key replaces the value. `memory forget NAME KEY` removes a note from active memory. It does not erase historical events, previous replies or copies already sent to a provider.

`bloody agent use ivy` or `/voice` links Ivy to future Control sessions. `bloody agent unlink` or `/unlink` disconnects them.

## Chat commands

| Command | Effect |
| --- | --- |
| `@name message` | Ask another teammate |
| `/remember key value` | Save a private note |
| `/share key value` | Save a note for everyone |
| `/memory` | Show active notes |
| `/forget key`, `/unshare key` | Remove a note |
| `/voice`, `/unlink` | Link or unlink future Control sessions |
| `/computer goal` | Request a local Mac task |
| `/approve ID`, `/deny ID` | Review a request |
| `/handoff name message` | Queue work for another teammate |
| `/every id seconds prompt` | Schedule a routine |
| `/on id event prompt` | Run on a local event |
| `/remove id`, `/routines` | Manage routines |

Only direct input runs a command. Text from a model, a handoff, a routine or a saved note cannot approve anything.

## Give a teammate a Mac task

### 1. Ask in chat

Enter `/computer Find the sample ID on the next page and tell me the elevation`.

### 2. Approve the request

In the requesting teammate's chat, type `/approve 7` with the actual request number, or `/deny 7`. A request expires after five minutes.

### 3. Start Control within 60 seconds

Bring the intended document to the front and start a new Control session with Control–Option–Space. Only the most recent grant can be claimed. Practice never consumes a grant.

A grant authorizes starting one supervised task. It does not pre-approve the clicks and typing inside it. The daemon never controls the Mac. See [Approvals and safety](https://bloodyagent.com/docs/approvals.md).

## Queue and hand off

```sh
bloody post ivy 'Suggest a better title'
bloody handoff atlas ivy 'Check whether the proposed title fits'
bloody history ivy
```

`post` queues work for the daemon. `chat` runs in the foreground. `history` shows the latest 100 activity entries. Routines and the queue are in [Routines](https://bloodyagent.com/docs/routines.md).

## Ask a vendor CLI

```sh
bloody ask codex ivy 'Refine this brief'
bloody ask grok ivy 'Suggest a concise alternative'
```

These run the official local CLI in a fresh temporary directory and send context over stdin. They request restricted execution and no subagents. The CLI owns authentication, billing and local policy. A signed-in CLI does not guarantee a subscription entitlement. An unsupported CLI or failed login returns an error and does not fall through to a paid API.

## Storage

The workspace is `~/Library/Application Support/bloodyagent/team` on macOS and `~/.bloodyagent` on Linux. Set `BLOODYAGENT_HOME` to a private directory of mode 0700 to move it. `events.jsonl` is plaintext and mode 0600. Keep secrets out of chat and memory. [Self-hosting details](https://github.com/pkyanam/bloodyagent/blob/main/docs/teammates.md) cover Docker and recovery.
