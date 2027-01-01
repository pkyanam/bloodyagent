# Voice

Source: https://bloodyagent.com/docs/voice
All pages: https://bloodyagent.com/llms.txt

> Local speech, clear commands and the review step.

Hex 4 runs on the Mac with an English Parakeet 0.6B speech model. Audio is transcribed locally. A model server is optional for clear local commands.

## When you speak

- Clear local commands can begin before you finish speaking.
- A short sequence of reversible commands can run locally.
- A new utterance or manual takeover clears queued steps.
- Anything else can go to your model. Without a provider, local commands still work.

> **Measured on one phrase**
>
> A 0.2.0 offline probe on an M4 Mac mini measured a median **603 ms** from speech onset to the local scroll suggestion for “Scroll down.” The five runs took 601 to 611 ms, with decoding between 30.7 and 46.0 ms.
>
> The probe excludes worker startup, microphone capture, remote models, input posting and screen change. It is one synthesized phrase, not a promise for every command.

## Review and take over

| Do this | How |
| --- | --- |
| Confirm a reviewed click, typing, Return, undo, or a model-proposed app launch or key | Say “confirm” or press Control–Option–Return within 15 seconds |
| Cancel | Escape |
| Pause | Move the mouse or type. Resume with Control–Option–Space |
| Quit | Press Escape twice |

A confirmation is single use. A spoken “confirm” needs a final transcript. See [Approvals and safety](https://bloodyagent.com/docs/approvals.md).

## Practice

**Try practice** switches to local previews with no actions and no screen capture. Practice never consumes a teammate grant.

Related: [Sight](https://bloodyagent.com/docs/sight.md) for visual requests, [Connect a model](https://bloodyagent.com/docs/models.md), [Troubleshooting](https://bloodyagent.com/docs/troubleshooting.md).
