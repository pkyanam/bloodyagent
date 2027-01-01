# Approvals and safety

Source: https://bloodyagent.com/docs/approvals
All pages: https://bloodyagent.com/llms.txt

> What waits for your confirm, what expires, and how to take over.

## Desktop review

Clicks, typing, Return, undo, and model-proposed app launches or keys wait for you. A model click shows a ring at the proposed location on the main display.

| Do this | How |
| --- | --- |
| Confirm | Say “confirm” or press Control–Option–Return within 15 seconds |
| Cancel | Escape |
| Take over | Move the mouse or type. Control pauses. Resume with Control–Option–Space |
| Quit | Press Escape twice |

A confirmation is single use and expires in 15 seconds. Check the target before approving a send, purchase, deletion or change to access.

## Teammate grants

`/computer goal` in chat creates a request. A teammate opens it with `/approve ID` or `/deny ID` in the requesting teammate's chat. A grant expires after five minutes and authorizes starting one supervised Control session linked to that teammate. Start Control within 60 seconds. Only the most recent grant can be claimed.

> **What cannot approve**
>
> The daemon never controls the Mac. Routines, handoffs, model replies and saved notes cannot approve an operation or grant permissions. The chat parser only acts on direct user input.

## Limits

- Visual tasks use a fresh observation per step and an eight-step limit.
- A successful input event does not establish that the app did what you intended.
- This is an early build. Use it on a non-sensitive desktop.

Related: [Voice](https://bloodyagent.com/docs/voice.md), [Teammates](https://bloodyagent.com/docs/teammates.md), [Routines](https://bloodyagent.com/docs/routines.md), [Privacy](https://bloodyagent.com/docs/privacy.md).
