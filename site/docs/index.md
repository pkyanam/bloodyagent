# Overview

Source: https://bloodyagent.com/docs
All pages: https://bloodyagent.com/llms.txt

> Give your Mac a goal by voice, or run teammates and routines from the CLI.

Give your Mac a goal by voice. Hex transcribes on the Mac, a local controller decides clear commands, and your model handles the rest. Speak again to steer, or move the mouse to take over.

> **Early macOS build**
>
> It can send real input to the focused app. A successful input event does not establish that the app did what you intended. Use it on a non-sensitive desktop.

```mermaid
flowchart TB
  A[Speech] --> B[Hex on Mac]
  B --> C{Clear command?}
  C -->|yes| D[Act or queue]
  C -->|no| E[Model]
  E --> D
```

## Start

- [Install](https://bloodyagent.com/docs/install.md): Get the Mac app 0.2.2 or the standalone CLI.
- [First five minutes](https://bloodyagent.com/docs/first-five-minutes.md): Start control, allow permissions and run one request.
- [Voice](https://bloodyagent.com/docs/voice.md): Local speech, clear commands and timing.
- [Sight](https://bloodyagent.com/docs/sight.md): Video mode with MiMo and DeepSeek.
- [Teammates](https://bloodyagent.com/docs/teammates.md): Roles, notes, handoffs and machine tasks.
- [Approvals and safety](https://bloodyagent.com/docs/approvals.md): What waits for confirm, and how to take over.
- [Routines](https://bloodyagent.com/docs/routines.md): Run a prompt on an interval or on a local event.
- [Connect a model](https://bloodyagent.com/docs/models.md): OpenCode Go, your own endpoint or a SkyCUA server.

## Platforms

| Platform | Status |
| --- | --- |
| Mac app | Apple silicon, macOS 15 or newer. Signed and notarized 0.2.2. |
| CLI on macOS | Teammates, routines, daemon and the Boat client. |
| CLI on Linux | Headless only: teammates, routines, daemon. See [Linux](https://bloodyagent.com/docs/linux.md). |
| Windows, iOS, Android | Unsupported. |
