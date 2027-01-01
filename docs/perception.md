# Continuous local perception contract

`bagdesktop frames <absolute-path>` is the opt-in native observation path that
replaces repeated `/usr/sbin/screencapture -x -m -t jpg <file>` subprocesses
for local visual steps. It is implemented in `desktop/frames.blood` in native
Blood using macOS CoreGraphics, ImageIO, CoreFoundation, and libc. It does not
spawn any helper subprocess, open a network connection, archive frames, or add
a new permission.

Set `BLOODYAGENT_PERCEPTION=continuous` in the launching environment to opt in.
The controller starts the helper during live listening with a configured provider
and Screen Recording permission. The default remains a one-shot capture. Only
the latest frame is kept locally. A model request may send that frame to
the configured endpoint.

## CLI contract

```
bagdesktop frames <ABSOLUTE_PATH>
```

* Exactly one argument. `ABSOLUTE_PATH` must start with `/`, have no trailing
  `/`, contain no NUL, have a final component other than `.` or `..`, and be at
  most 1000 UTF-8 bytes (leaving room for the sibling temp suffix under macOS
  `PATH_MAX`).
* Wrong arity or an invalid path prints `bagdesktop: ...` to stderr and exits
  `2` before calling any screen API or creating any file.
* Before capture and before creating any file, it calls
  `CGPreflightScreenCaptureAccess()`. It **never** calls
  `CGRequestScreenCaptureAccess()`, opens System Settings, or asks for access.
  If preflight is false it prints
  `bagdesktop: screen recording permission is required for frames` to stderr,
  exits `1`, emits no stdout, and leaves the destination untouched.
* The same preflight is checked before every capture. If permission is revoked
  while running, it prints `bagdesktop: screen recording permission is
  unavailable for frames` to stderr and exits `1` without emitting a frame.
* On success it runs until stopped. Its only stdout lines are

  ```
  frame <SEQUENCE>
  ```

  written unbuffered with `write(1, ...)`, one line per successful fresh
  frame. `SEQUENCE` starts at `1` and increments by one. A line is emitted only
  after the JPEG has been captured, encoded, written completely to a private
  temp file, closed, and renamed over the destination.
* It stops with exit `0` when the original parent is gone (`getppid()` differs
  from the startup parent, checked before capture, after encoding before
  rename, and at least every 50 ms while waiting). If the parent was already
  gone (or PID 1) at startup, it exits `0` immediately.
* A broken stdout pipe or failed/short stdout write stops it immediately (the
  default `SIGPIPE` or the failed `write` path). It installs no signal handler
  and performs no cleanup that depends on a graceful shutdown beyond normal
  process exit; the temp file is removed on any failed write.
* Exit codes: `0` parent exit/broken stdout; `1` missing or revoked Screen
  Recording permission, CoreFoundation/ImageIO setup failure, or failure to
  create/write/rename the destination file; `2` usage/path error.
* Stderr is used only for fatal diagnostics, never per frame. No `ready` line
  is printed (unlike `watch`); the first stdout line is the first fresh frame.

### Capture and cadence

* Display: `CGMainDisplayID()` only, one image from `CGDisplayCreateImage`.
  Full main-display resolution, no other displays, no cursor/audio/window
  metadata beyond the display image itself.
* Encoding: fresh `CFMutableData` plus ImageIO
  `CGImageDestinationCreateWithData` with UTI `public.jpeg`, one image, default
  JPEG options. No image or encoded data is retained after the frame.
* Cadence: at most 5 Hz (`FRAME_RATE_HZ = 5`, `FRAME_INTERVAL_NS = 200 ms`).
  The interval is measured start-to-start using
  `clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)`, so slow capture lowers the
  effective rate and can never exceed 5 Hz. The first attempt is immediate.
  Waiting uses slices of at most `50 ms` so parent exit is observed promptly.
* A capture/encode miss (null image, zero dimensions, failed finalize, empty
  data) emits **no** line, leaves the existing destination untouched, does not
  advance `SEQUENCE`, and retries at a later cadence slot. A temp/write/rename
  failure is fatal (`1`) and removes the temp file; the destination remains
  either the previous complete frame or absent.

### Single private latest file

* Destination directory must already exist and is expected to be a private
  per-session directory (mode `0700`) owned by the controller. The helper does
  not create or chmod directories.
* For every frame, `mkstemp(<path>.tmp.XXXXXX)` creates an exclusive sibling in
  the same directory, then `fchmod(fd, 0600)` makes it owner read/write only.
  The full JPEG is written, the fd is closed, and `rename(temp, <path>)`
  replaces the destination in one step. Readers see either the previous
  complete file or the new complete file, never a partial frame.
* The destination's prior permission bits are not preserved; final files are
  always `0600`. The rename replaces a destination symlink itself rather than
  following it.
* There is one latest destination file and only one transient sibling temp
  file while a frame is being replaced. No history, archive, ring buffer, or
  old-frame retention exists. The file is not `fsync`ed (atomic visibility, not
  crash durability), keeping per-frame latency low.

## Controller lifecycle

The listening session in `session.blood` creates a temporary file and drains
the helper's frame notifications. Until a frame arrives, the visual path can
use one-shot capture. Leaving the listening loop aborts the child and removes
the file. The helper runs at up to five frames per second. This rate measures
local capture only. It does not describe remote inference or action speed.

## MiMo video mode

The notch switch selects `panel-video` for the next Control session. This starts
`bagdesktop video-frames` without requiring the continuous capture environment
variable. The helper still publishes one latest JPEG. The controller keeps up
to four earlier samples in memory, spaced at least 350 ms apart, and discards
history on cancellation or session exit. It requires a fresh frame after input.

For a visual decision, the controller takes samples from the preceding two
seconds and adds the current frame. It packs them into a silent MJPEG MP4 at
400 ms per frame. Sample timing is approximate. A temporary request file is
removed when the decision finishes. An incompatible frame size or insufficient
history falls back to the current JPEG. Missing fresh capture blocks the request.

The observation request sends the task and the clip's ordered JPEG frames to
MiMo V2.6 Flash through Go. Adjacent duplicates are skipped. The MP4 container
stays local. In synthetic color tests, MiMo repeated or missed states when given
the MP4, and reported them in order from frames alone. MiMo is asked to describe ordered events, the last frame and relevant visible text in
plain text. It receives no action schema and does not choose actions. Its reply
is trimmed, stripped of control characters except newline, capped at 2000 bytes
on a UTF-8 boundary and treated as unavailable if empty.

The action request goes separately to DeepSeek V4.1 Flash through Go. It
contains the task, history, the single last JPEG from the clip as the current
screen, and MiMo's description inside a clearly delimited untrusted block. MiMo
output is never parsed as an action. Only DeepSeek's reply is parsed and encoded
as the action. The observation request has a 16 second limit and the action
request has a 14 second limit inside the controller's 32 second limit for clips.
If every sampled frame is identical, the helper skips MiMo and states that
nothing changed. DeepSeek runs without extended reasoning for screen actions,
which gave more accurate click coordinates in synthetic tests.

If the MiMo request fails, times out or returns no usable text, the action
request still runs with the latest frame and a block stating that video
interpretation was unavailable, so DeepSeek must not claim knowledge of earlier
changes. When no clip is available, including startup, the controller skips
MiMo and sends a single JPEG directly to DeepSeek. Each decision uses two Go
requests when a clip is present. There is no continuous remote stream.
Interrupts can cancel a pending chain but cannot recall data already sent.
