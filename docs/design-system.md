# How bloodyagent looks

One kit draws everything. The screens say what something *is* (a choice, a fact,
a question, a failure) and the kit decides how it looks.

| Where | What it holds |
| --- | --- |
| `design/tone` | the colours and sizes shared by the window and the secure form |
| `design/kit/tokens.blood` | every other colour, size, space and type |
| `design/kit` | the parts: sidebar, chat, pages of rows, generated interfaces, live screen |
| `ui/` | what the app shows. No colours, fonts or layout here |
| `design/studio` | the same parts with made-up data, for trying things out |

## Rules

1. **Calm.** One thing to do on a page. One solid button in sight.
2. **Few words.** A label is at most 28 letters. No sentence explains a control.
3. **Readable.** Body text is 16 points, labels 15, and nothing is under 13. Text keeps a contrast of 4.5 to 1, on glass too.
4. **No lines to shout.** No coloured bars on cards, no frame around everything. Groups are quiet fills.
5. **Red means trouble**, or blood. Nothing else is red.
6. **Signs, not pictures.** SF Symbols on a Mac, Lucide on Linux. No emoji but the drop.
7. **The system asks for power.** Touch ID and password sheets are never copied or announced by a second question.
8. **Yes only by hand.** Clicks and keys made by programs do not answer questions or fill secrets.
9. **Glass stays under text**, and turns solid when the person asks for less transparency.
10. **No people and no hands** in drawings. The mascots are the only characters.

`.github/ci/policy.sh` refuses raw colours, fonts and layout in the screens, long
labels, small text and emoji. `design/kit/tokens_tests.blood` measures contrast.
The CI job "Linux window" opens the real window and keeps pictures of it.

## Changing something

Change the token or the part, never one screen. Look at it in the studio, in
light and dark, narrow and wide, before the app:

```sh
design/pic.sh /tmp/look.png --dark --details
```

Pictures of the real app come from a workspace made for it, never from a real one:

```sh
BLOODYAGENT_HOME=/tmp/demo bloodyagent --light --steps "settings" --picture /tmp/settings.png
```
