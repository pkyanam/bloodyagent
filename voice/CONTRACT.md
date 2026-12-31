# bagvoice contract

`bagvoice` is the standalone macOS microphone source for the voice controller.
It is a Blood 0.0.28 package (`voice/package.blood`, entry `bagvoice.main`)
implemented with Blood `extern service` / `@c_fn` declarations only; there are
no C, Objective-C, Swift or shell sources in `voice/`.

Build from `voice/`:

```sh
blood check
blood test
blood build --release -o ../.build/bagvoice
```

## Live mode (no arguments)

```sh
bagvoice
```

Captures the default macOS input with AudioToolbox AudioQueue input, converted
by AudioQueue to 16 kHz mono signed 16-bit little-endian PCM, and writes a
continuous stream of complete packets to stdout. Nothing else is written to
stdout.

Each packet is exactly **321 bytes**:

| offset | bytes | meaning |
| --- | --- | --- |
| 0 | 1 | tag byte `'v'` (`0x76`) |
| 1 | 320 | 160 mono signed 16-bit little-endian PCM samples, 16000 Hz (10 ms) |

This is the frame format expected by Hex 4 `--voice-pcm focus`; `bagvoice`
never launches Hex or handles recognition.

Diagnostics go to stderr only. Live mode writes nothing to stdout before the
first complete frame.

### Permission

Before opening AudioQueue the process reads
`+[AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio]` through
the Objective-C runtime (AVFoundation) without prompting:

- denied/restricted: print a diagnostic to stderr and exit `1` without opening
  the microphone;
- not determined: starting AudioQueue raises the macOS microphone prompt, the
  process waits for the result (checking its parent every 100 ms), exits `1`
  with a diagnostic if denied/restricted or after 30 s, and proceeds when
  granted;
- authorized: starts capture; if no audio arrives within 10 s it reports
  `NoAudio` and exits `1`.

### Parent exit and broken stdout

Live mode records `getppid()` at startup and checks it every loop (at most
~5 ms apart). If the parent disappears (the process is reparented, or the
recorded parent is no longer alive), capture stops, the AudioQueue is stopped
and disposed, memory is freed, and the process exits `0`. `SIGPIPE` is restored
to default; `write_out_or_broken_pipe` failure is treated as parent closure and
also exits `0`. The 64 KiB mirrored lock-free ring buffer between the
AudioQueue callback and stdout writer never blocks or allocates in the
callback; overflow is counted and old unread audio is dropped.

## Synthetic mode

```sh
bagvoice --synthetic [N] [--realtime]
```

Emits `N` deterministic packets (default `100`) and exits `0`. With
`--realtime`, packets are paced 10 ms apart and parent exit is checked between
packets. Synthetic samples are a 37-sample (~432 Hz) integer triangle wave at
16 kHz: for global sample index `i`, `level = i % 37` folded at 19, sample =
`level * 1000 - 8000` (i16, little-endian). Packet `p` uses indices
`p*160 .. p*160+159`. The output is byte-for-byte reproducible and independent
of the microphone or permission state.

`bagvoice --help` prints usage to stdout and exits `0`. Unknown arguments or a
non-numeric count print a diagnostic to stderr and exit `2`.

## Tests

`blood test` exercises packet framing, deterministic synthetic samples and
endianness, fragmented stream packetization, CLI parsing, ABI struct sizes,
permission-status mapping, and the lock-free mirrored ring (wrap, overflow,
free). Tests allocate the ring directly and never open AudioQueue, activate the
microphone, or request permission.
