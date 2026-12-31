# Continuous local perception contract

`bagdesktop frames <absolute-path>` is the opt-in native observation path that
replaces repeated `/usr/sbin/screencapture -x -m -t jpg <file>` subprocesses
for local visual steps. It is implemented in `desktop/frames.blood` in native
Blood using macOS CoreGraphics, ImageIO, CoreFoundation, and libc. It does not
spawn any helper subprocess, open a network connection, archive frames, or add
a new permission.

The helper is implemented; the controller-side opt-in wiring in root-owned
files (`platform.blood` / `session.blood`) is deliberately separate. Without
that wiring, all existing behavior (including one-shot `screencapture`) is
unchanged. This document is the exact integration contract for that wiring.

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

## Controller opt-in integration

Only enable this path when the user/controller opts in (for example an
explicit local setting or environment flag) and the existing permission probe
reports `screen_capture=1`. Do not enable it automatically for users who have
not opted in, and do not use it to request permission. If opt-in is off or the
helper cannot start, keep the existing one-shot capture behavior.

When opted in:

1. **Create one private directory** owned by the session, mode `0700` (for
   example under the existing temporary/support root), and choose
   `latest = "<private-dir>/latest.jpg"` as an absolute path matching the path
   rules above. Keep this directory for the child's lifetime and remove it when
   the child is gone.
2. **Spawn once per controller/session**, beside the existing `watch` child:

   ```text
   argv:      [<dir>/bagdesktop, "frames", latest]
   stdin:     none/closed
   stdout:    captured pipe (line reader)
   stderr:    inherited/captured for diagnostics
   own_group: true
   reset_sigpipe: true   # child should die/stop on broken stdout
   ```

   Do not start a new `frames` process per visual step. There is no handshake:
   read stdout lines, and treat absence of any line as "no fresh frame yet".
   Drain stdout even when not executing a visual step so the child is never
   blocked on its one-line writes.
3. **On each `frame N` line**, `N` is monotonically increasing. The destination
   is already atomically replaced with a complete JPEG for that fresh capture
   (or a newer complete capture if the controller reads slightly later). Open
   and read the destination (or copy it into the per-request temp file passed
   to the vision helper) immediately; a concurrent replacement cannot corrupt
   the open snapshot. Do not read/truncate/rename the destination yourself and
   do not expect the previous frame to remain available. If the read reports
   `ENOENT` before any frame has arrived, treat it as no frame and skip the
   visual capture rather than using stale data.
4. **Freshness:** `frame N` proves a fresh capture completed after the previous
   line. If the controller needs one-new-frame-per-decision strictly, wait for
   a line with `N > last_seen` or accept the latest complete frame; either way
   do not reuse a frame from an earlier step as new. The destination is always
   the single latest file; there is no archive to query.
5. **Stop and interruption:** keep the existing `watch` stream, permission
   checks, double-Esc/cancel/pause logic, and interruption behavior exactly as
   they are. `frames` only observes and never posts input, so it can run beside
   `watch` and existing one-shot `bagdesktop` commands without changing them.
   On session end, cancel, pause-to-stop, or controller exit, close/abort the
   `frames` child (kill its process group if needed), reap it, and remove the
   private directory. If the controller dies, the child notices the parent
   change within 50 ms (or immediately if already reparented) and exits `0`.
6. **Failure handling:** if spawn fails or the child exits unexpectedly, record
   a diagnostic and fall back to the existing one-shot capture only when
   opt-in and the user's screen-sharing permission allow it; never prompt for
   Screen Recording from this path and never retry-loop a denied preflight.
   Keep existing privacy/screen-sharing gates (`screen_allowed`) authoritative
   before reading the latest file into the vision helper.

## Privacy invariants

* No network, no subprocess, no shell, no archive, no persistent history, no
  logs of pixel data.
* Capture is main display only, JPEG only, delivered to the single private
  latest file. The parent should keep the directory `0700`; the helper forces
  the file to `0600` and exclusive temp creation.
* Missing preflight permission fails closed without requesting access or
  creating/replacing the destination.
* Existing tests are pure logic (path, cadence, temp template, line format);
  development and unit tests do not capture the user's screen. Running a real
  capture requires a parent with Screen Recording already granted and an
  explicit opt-in.
