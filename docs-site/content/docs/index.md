---
title: Overview
description: Give your Mac a goal by voice, or run teammates and routines from the CLI.
---

Give your Mac a goal by voice. Hex transcribes on the Mac, a local controller decides clear commands, and your model handles the rest. Speak again to steer, or move the mouse to take over.

:::warning[Early macOS build]
It can send real input to the focused app. A successful input event does not establish that the app did what you intended. Use it on a non-sensitive desktop.
:::

```mermaid
flowchart TB
  A[Speech] --> B[Hex on Mac]
  B --> C{Clear command?}
  C -->|yes| D[Act or queue]
  C -->|no| E[Model]
  E --> D
```

## Start

:::cards
::card[Install](./install.md){icon=download}
Get the Mac app 0.2.2 or the standalone CLI.
::card[First five minutes](./first-five-minutes.md){icon=rocket}
Start control, allow permissions and run one request.
::card[Voice](./voice.md){icon=play}
Local speech, clear commands and timing.
::card[Sight](./sight.md){icon=eye}
Video mode with MiMo and DeepSeek.
::card[Teammates](./teammates.md){icon=command}
Roles, notes, handoffs and machine tasks.
::card[Approvals and safety](./approvals.md){icon=shield}
What waits for confirm, and how to take over.
::card[Routines](./routines.md){icon=clock}
Run a prompt on an interval or on a local event.
::card[Connect a model](./models.md){icon=plug}
OpenCode Go, your own endpoint or a SkyCUA server.
:::

## Platforms

| Platform | Status |
| --- | --- |
| Mac app | Apple silicon, macOS 15 or newer. Signed and notarized 0.2.2. |
| CLI on macOS | Teammates, routines, daemon and the Boat client. |
| CLI on Linux | Headless only: teammates, routines, daemon. See [Linux](./linux.md). |
| Windows, iOS, Android | Unsupported. |
