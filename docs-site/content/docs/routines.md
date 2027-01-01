---
title: Routines
description: Run a prompt on an interval or when a local event fires.
icon: clock
---

## On a clock

```sh
bloody routine every weekly ivy 604800 'Summarize recent decisions'
```

`routine every ID NAME SECONDS PROMPT` saves a routine for a teammate. The interval is 60 to 31536000 seconds. Intervals start when the routine is saved. Missed intervals coalesce into one job.

## On an event

```sh
bloody routine on review ivy draft 'List outstanding design questions'
bloody emit draft
```

`emit EVENT` fires an explicit local event. Routines have no background access to mail or other accounts.

## Run the queue

```sh
bloody pending
bloody daemon --once
bloody daemon
```

`daemon --once` checks due routines and handles at most one job. `daemon` checks due work once per second when idle, opens no network listener, and stops with Ctrl-C. `bloody post` and `bloody handoff` also queue jobs for the daemon.

## Manage

```sh
bloody routine list
bloody routine remove weekly
```

In the owning teammate's chat: `/every ID SECONDS PROMPT`, `/on ID EVENT PROMPT`, `/routines`, `/remove ID`.

:::warning[Costs and limits]
Routines and handoffs use the configured API provider and can incur charges. They generate text. They cannot grant permissions or run input commands, and the daemon never controls the Mac.
:::

Related: [Teammates](./teammates.md), [Connect a model](./models.md), [Privacy](./privacy.md).
