# Troubleshooting

Source: https://bloodyagent.com/docs/troubleshooting
All pages: https://bloodyagent.com/llms.txt

> Fixes for the errors you are most likely to see.

Run `bloody doctor` first. It lists the helpers, Hex worker, speech model, whether visual reasoning is configured, and the desktop helper's check.

## Permissions and input

**Blocked · Enable Accessibility using the gear, then restart control.**

Allow **Accessibility** in System Settings → Privacy & Security, then restart control. Scrolling, clicks and keyboard actions need it.

**Blocked · Couldn't find ... in Applications.**

Spell the app name as it appears in Applications, and keep the app there. Without a provider, a partial phrase is not treated as a launch command.

**Scroll or clicks land in the wrong place.**

Update to 0.2.2. Releases since 0.2.0 correct scroll and click targeting.

## Speech and models

**Nothing is transcribed.**

Check **Microphone** permission and reopen the app after granting **Input Monitoring**. The microphone stays off until you start control. In the notch, check that control is listening.

**No reply. Check the model connection or sign-in.**

Free-form requests need a provider. For OpenCode Go, sign in with `~/.opencode/bin/opencode` and create the marker file. For your own endpoint, check the environment variables in [Connect a model](https://bloodyagent.com/docs/models.md). Local commands still work without a provider.

**Video unavailable.**

Video needs OpenCode Go sign-in and access. For `bloody video`, use a regular MP4 up to 6 MiB. For MiMo video mode, turn the switch on again after each launch and allow Screen Recording. If MiMo fails, the step falls back to the latest frame.

## Reviews and teammates

**A review expired.**

Clicks, typing, Return, undo and model-proposed launches or keys wait 15 seconds for confirm. A teammate grant waits five minutes. Start Control within 60 seconds of approving a grant, and note that only the most recent grant can be claimed.

**Unknown teammate. Use agent list.**

Create the teammate first with `bloody agent add NAME ROLE`. The default is atlas.

**Replay stops at a bad line.**

A truncated tail or invalid sequence stops replay. Preserve `events.jsonl` before repairing a partial last line.

**Workspace permission errors.**

Set `BLOODYAGENT_HOME` to a private directory of mode 0700. On Linux the default is `~/.bloodyagent`.

## Still stuck

[Build from source](https://bloodyagent.com/docs/build.md) lists the test commands. [Privacy](https://bloodyagent.com/docs/privacy.md) lists what is sent, and [Linux](https://bloodyagent.com/docs/linux.md) explains why desktop features are unavailable there.
