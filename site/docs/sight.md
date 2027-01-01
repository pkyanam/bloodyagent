# Sight

Source: https://bloodyagent.com/docs/sight
All pages: https://bloodyagent.com/llms.txt

> Video mode sends recent frames to MiMo and the current screen to DeepSeek.

Video mode is opt-in. It starts with the MiMo video switch in the notch gear and uses OpenCode Go for visual requests.

> **Not realtime**
>
> A visual step typically takes about 8 to 13 seconds on realistic screens. A task gets a fresh observation per step and stops at eight steps.

## Turn it on

### 1. Sign in to OpenCode Go

Use the OpenCode CLI at `~/.opencode/bin/opencode`.

### 2. Turn on MiMo video

In the notch, open the gear and switch on **MiMo video**. The switch resets at launch.

### 3. Allow screen recording and start Control

Screen Recording is required. Practice never captures the screen.

### 4. Ask about a change

Try switching tabs, then ask “What changed?” Keep sensitive windows out of view.

## What is sent

```mermaid
flowchart TB
  A[Task + 5 frames] --> B[MiMo V2.6 Flash]
  B -->|plain text| C[DeepSeek V4.1 Flash]
  C --> D[Next action]
```

While listening, the app samples the main display locally at up to 5 Hz. It keeps one latest frame and up to four earlier samples in memory. A visual request sends the task and up to five ordered frames from the last two seconds to **MiMo V2.6 Flash** through Go. MiMo describes what changed and what is visible in plain text. It receives no action schema and does not choose actions.

**DeepSeek V4.1 Flash** then receives the last frame as the current screen, the task, recent context and MiMo's description in an untrusted block, and picks the next action. Each visual step makes two Go requests.

| Detail | Behaviour |
| --- | --- |
| Clip | Packed as a silent local MP4, not sent. Adjacent duplicate frames are skipped |
| Same frame | Identical frames are detected locally and skip MiMo |
| Limits | MiMo gets 16 s. If it fails or times out, DeepSeek continues from the current frame alone |
| Startup | Before a clip exists, DeepSeek gets one frame and no MiMo request |
| Switch | Visual requests use Go even with another default provider |

## Check a recording

```sh
bloody video demo.mp4 "What changed between the first and last frames?"
```

This sends the entire MP4, including any audio, to MiMo through Go. Use a regular file up to 6 MiB. It prints an answer only and never chooses desktop actions. Both video options use your Go allowance independently of the default provider marker.

Related: [Connect a model](https://bloodyagent.com/docs/models.md), [Privacy](https://bloodyagent.com/docs/privacy.md), [Approvals and safety](https://bloodyagent.com/docs/approvals.md).
