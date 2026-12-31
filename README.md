# bloodyagent

A macOS voice controller written in Blood 0.0.28. The controller runs the official [Hex 4 beta](https://anoma.ly/hex/blood/) voice worker locally. A separate vision provider can propose an action on a screenshot.

## Build and test

The controller and vision adapter build independently on Apple silicon. Live input still needs the microphone and desktop helpers. The desktop contract is a design document.

```sh
blood check && blood test
blood run -- replay tests/hex.ndjson
blood run --release -- bench
(cd vision && blood check && blood test && blood build)
```

Replay is offline. The included fixture was produced by Hex 4.0.0-beta.40 with synthetic speech. Expect two decisions from ten events, opening Safari and scrolling down. Replay only prints decisions. Bench measures decoding a Hex event and matching a direct command. It excludes speech, desktop dispatch, visual reasoning and rendering.

## Voice

`make setup` looks for a compatible installed Hex 4 and English Parakeet 0.6B. It downloads missing dependencies separately to `~/Library/Application Support/bloodyagent` and verifies the pinned downloads. The [Hex third-party notices](https://github.com/anomalyco/hex/blob/fbcfd2e5fcd4a24a55d00f583ae6073b3be2dc33/THIRD_PARTY_NOTICES.md) describe the model terms. Both Hex 3 and 4 use the same bundle ID. The controller looks specifically for the Blood executable.

Override the executable or GGUF path with `BLOODYAGENT_HEX` or `BLOODYAGENT_SPEECH_MODEL`. Run `blood run -- doctor` to check discovery. For offline timing, `probe FILE.pcm` feeds Hex 10 ms frames at real-time speed. Each frame is byte 0x76 followed by 160 mono signed 16-bit little-endian samples at 16 kHz.

## Session behavior

- Control-Option-Space toggles listening. Physical input pauses the session until the hotkey is pressed again. Escape cancels, double Escape exits.
- Clear local commands such as “open Safari”, “switch apps” and “scroll down” can run on an interim transcript. A revised transcript cannot trigger another early action in the same phrase.
- Clicks, typing, Return, undo and model-proposed keys require explicit confirmation. Say “confirm” or use Control-Option-Return within 15 seconds. This conservative rule covers sends, purchases, deletion and permission prompts without trusting a model's description of a button.
- Visual requests are bounded to eight actions. Each step uses a fresh main-display image. A new utterance interrupts a pending model call. Practice mode skips screen capture and desktop execution.

## Vision endpoints

Set the following environment variables in the launching terminal. Keep keys outside the repository.

| Variable | Meaning |
| --- | --- |
| BLOODYAGENT_BASE_URL | HTTPS API base ending in /v1. Local loopback HTTP is supported. |
| BLOODYAGENT_MODEL | A model that accepts image input and returns structured text |
| BLOODYAGENT_API_KEY | Provider secret |
| BLOODYAGENT_API | chat (default), responses, or anthropic |
| BLOODYAGENT_SERVICE_TIER | Optional provider tier such as priority for a supported OpenAI model |
| BLOODYAGENT_PROVIDER_SORT | Optional OpenRouter chat routing preference such as latency or throughput |

Choose the protocol supported by the specific model. The vision adapter uses system curl for HTTPS. A request sends a JPEG, spoken task and recent action history to the configured provider. Keep sensitive content off the display. Transcript text and review prompts appear in the terminal. No provider is configured by default.

The controller borrows the fast and slow decision pattern from [SkyCUA](https://arxiv.org/abs/2612.48821). The direct command layer is deterministic. Generic vision providers do not reproduce the paper's trained action heads.
