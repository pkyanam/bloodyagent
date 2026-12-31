# bagdesktop contract

`bagdesktop` is the native macOS input / observation helper for the desktop agent.
It is a standalone Blood 0.0.28 package (`desktop/`) that talks to CoreGraphics,
CoreFoundation, and libc directly through Blood `extern service` declarations.
There are no C, Objective-C, Swift, or shell sources in this package.

Build (from `desktop/`):

```sh
blood build desktop.main -o bagdesktop
```

The binary is `bagdesktop`. It is the only deliverable the parent process needs.
Process spawning, policy, screenshots and the `.app` bundle are the
parent's job, not `bagdesktop`'s.

## Commands

```
bagdesktop check
bagdesktop watch
bagdesktop frames <absolute-path>
bagdesktop video-frames <absolute-path>
bagdesktop scroll <signed-int>
bagdesktop key <named-key>
bagdesktop click <x> <y>
bagdesktop type <text>...
bagdesktop open <app-name>
bagdesktop --help | help
```

Unknown commands, wrong arity, or bad arguments print `bagdesktop: ...` to stderr
and exit `2` without posting anything. Help prints usage to stdout and exits `0`.

All one-shot input commands (`scroll`, `key`, `click`, `type`) print nothing and
exit `0` on success. On a CoreGraphics creation failure they print an error to
stderr and exit `1`. They never wait for or prompt for permissions.

`open <app-name>` takes exactly one literal application name, rejects an empty
name, a name starting with `-`, or a name containing NUL, and runs
`/usr/bin/open -a <app-name>` directly with no shell. It prints nothing on
success and exits `0`; a spawn failure or nonzero `/usr/bin/open` status prints
`bagdesktop: ...` to stderr and exits `1`. Wrong arity exits `2`.

### `check`

Reads TCC status without prompting and prints the original four lines to stdout,
in this order, each `name=0` or `name=1`, followed by two additive diagnostic
lines:

```
accessibility=<0|1>      AXIsProcessTrusted()          (posting + listening)
post_events=<0|1>        CGPreflightPostEventAccess()  (synthetic events)
listen_events=<0|1>      CGPreflightListenEventAccess() (keyboard/mouse tap)
screen_capture=<0|1>     CGPreflightScreenCaptureAccess() (reported for the parent)
control_ready=<0|1>      posting access and listen_events both available
missing=<none|accessibility,listen_events>  missing permissions for Control
```

`control_ready` is `1` when posting is allowed (`accessibility=1` or
`post_events=1`) and `listen_events=1`. Screen Recording is **not** required for
local Control actions or hotkeys; `screen_capture` is informational and only
remote visual tasks need it. `missing` lists `accessibility` when neither
`accessibility` nor `post_events` is granted, and `listen_events` when
`listen_events=0`, joined with `,` in that order (`none` when both are ready).
The text after the four original lines is additive; the first four lines keep
their exact order and format.

Exit code is `0` for any combination of values.

### `watch`

Long-running. Requires Accessibility / Input Monitoring listen access; if the
event tap cannot be created, prints `bagdesktop: ...` (with a hint to allow
Accessibility and Input Monitoring) to stderr and exits `1` without printing
`ready`.

On success it prints `ready\n` first (flushed immediately), then newline-separated
plain words on stdout, one per line, unbuffered, in this vocabulary:

| line      | meaning                                                        |
|-----------|----------------------------------------------------------------|
| `ready`   | tap installed, stream is live                                  |
| `toggle`  | physical Ctrl+Option+Space key-down                            |
| `confirm` | physical Ctrl+Option+Return (or keypad Enter) key-down         |
| `stop`    | second physical Escape key-down within the double-Esc window   |
| `cancel`  | a single physical Escape key-down (emitted after the window)   |
| `pause`   | any other physical keyboard/mouse/scroll activity              |

Rules and timing:

* **Own events are excluded.** Every event posted by `bagdesktop` (`scroll`,
  `key`, `click`, `type`) is tagged with `kCGEventSourceUserData = 0x4241474445534B31`
  ("BAGDESK1") and comes from this process. `watch` ignores any tapped event whose
  user-data field equals that tag or whose source PID equals its own PID.
* **Chord timing.** Chords are recognised on the non-modifier key-down (Space,
  Return/Enter) while flags contain both Control (`0x40000`) and Option/Alternate
  (`0x80000`). Modifier-only events (`FlagsChanged`, e.g. Control or Option going
  down or up) never produce `pause`, and neither does the chord key-down/up, the
  other modifier, or key auto-repeat. Pressing Ctrl+Option+Space therefore emits
  only `toggle`; Ctrl+Option+Return emits only `confirm`.
* **Esc.** Escape key-down never produces `pause`.
  The first Escape arms a window of 400 ms (`ESC_WINDOW_MS`). A second Escape
  key-down strictly less than 400 ms later emits `stop` immediately and clears the
  pending Escape (no `cancel`). If the window elapses first, `cancel` is emitted
  (the loop wakes at least every 100 ms). If any other physical activity or chord
  arrives while a single Escape is pending, `cancel` is emitted first, then that
  event's output. Escape key auto-repeat is ignored.
* **`pause` throttle.** Qualifying physical activity emits `pause`, at most once
  per 125 ms (`PAUSE_THROTTLE_MS`); the first activity after start or after a
  quiet 125 ms emits immediately. This keeps mouse-move floods off stdout.
  Qualifying activity: any non-modifier key-down other than the chords and
  Escape (auto-repeat ignored), mouse move/drag, any mouse button down/up, and
  scroll wheel.
* **Ordering.** When one physical event causes two lines (pending `cancel` then
  `pause`/`toggle`/`confirm`), they are written in that order in one piece.
* **Parent exit.** `watch` checks `getppid()` on every run-loop wakeup (at most
  ~100 ms apart) and exits `0` as soon as its parent is gone or if it was already
  reparented to PID `1` at startup. If stdout is closed first, the process dies
  on `SIGPIPE` (or exits when a write fails). The tap is invalidated when the
  process exits.
* If macOS disables the tap (`kCGEventTapDisabledByTimeout` /
  `kCGEventTapDisabledByUserInput`), the callback re-enables it immediately and
  keeps waiting for events.

`watch` does not inject anything and does not change any state on the machine.

### `frames <absolute-path>`

Long-running, opt-in continuous observation helper. It never posts input and
never requests permission. `bagdesktop frames` requires exactly one argument:
an absolute file path (starts with `/`, no trailing `/`, no NUL, final
component not `.` or `..`, at most 1000 UTF-8 bytes). Wrong arity or an invalid
path prints `bagdesktop: ...` to stderr and exits `2` before touching the
screen or filesystem.

Before capture and before creating any file it calls
`CGPreflightScreenCaptureAccess()`. If that is false, it prints
`bagdesktop: screen recording permission is required for frames` to stderr and
exits `1`; it never calls `CGRequestScreenCaptureAccess()` or opens settings.
The preflight is repeated before every capture; if permission disappears
mid-run it exits `1` without emitting a frame.

It captures the main display (`CGMainDisplayID`, `CGDisplayCreateImage`),
encodes one fresh JPEG in memory with ImageIO (`public.jpeg`), and atomically
replaces the one destination file through a sibling `mkstemp` file
(`<path>.tmp.XXXXXX`, mode `0600`) followed by `rename`. It prints exactly

```
frame <SEQUENCE>
```

unbuffered on stdout only after the capture, JPEG encode, write, and rename
have all succeeded; `SEQUENCE` starts at `1` and increments by one per
successful replace. A capture/encode miss emits nothing, leaves the previous
destination untouched, does not advance the sequence, and retries at the next
cadence slot. `FrameOutcome.Failed` (permission lost, temp/write/rename
failure) prints `bagdesktop: ...` to stderr and exits `1`.

Cadence is capped at 5 Hz (`FRAME_INTERVAL_NS = 200 ms`, measured start to
start with `clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)`). The first frame is
attempted immediately. Waits are sliced into at most 50 ms sleeps so parent
exit is noticed promptly. If capture takes longer than 200 ms the effective
rate is lower, never higher. While `getppid()` differs from the startup parent
(including being reparented at startup), it exits `0` without capturing more.
A failed or short stdout write, or a broken pipe, stops it immediately. Every
CoreGraphics/ImageIO/CoreFoundation object is released each frame. The helper
uses no network, no subprocess, no archive, and retains no old frames: the
destination is the single latest JPEG and is not fsynced (not crash-durable).
The destination's existing permission bits are not preserved; new and replaced
files are always `0600`. The destination's parent directory must already exist
and should be private (`0700`); the helper does not create or chmod it. A
rename replaces a destination symlink itself rather than following it.

See `docs/perception.md` for the parent opt-in and reading contract.

### `video-frames <absolute-path>`

Uses the same permissions, cadence, atomic JPEG publication and frame notices as `frames`. The longest edge is limited to 1280 pixels, preserving the aspect ratio. The controller handles history and encoding.

### `scroll <signed-int>`

Before posting scroll or click input, the helper reads back each native event
location and refuses the sequence if the coordinates differ from the target.
This checks event construction. An app may still ignore a posted event.

Targets the visible center of the frontmost normal document window, ignoring
floating panels. Reads window geometry and layer only. Sets the location on
the event itself so the pointer stays where the user left it. One unit is
40 pixels. Positive scrolls up and negative scrolls down. A zero value is a
no-op. Missing permission or a missing window returns an error.

### `key <named-key>`

Sends a key press (down then up) using virtual key codes. Accepted names:

* Single keys: `tab`, `escape`/`esc`, `return`/`enter`, `space`, `delete`/`backspace`,
  `forwarddelete`, `up`, `down`, `left`, `right`, `home`, `end`, `pageup`, `pagedown`,
  `a`..`z`, `0`..`9`, `comma`, `period`, `slash`, `minus`, `equal`, `semicolon`,
  `quote`, `backslash`, `grave`, `leftbracket`, `rightbracket`.
* Chords: zero or more modifier prefixes `cmd-`, `ctrl-`, `opt-`/`alt-`, `shift-`
  followed by any single key above. Examples: `cmd-tab`, `cmd-l`, `cmd-z`,
  `cmd-shift-z`, `cmd-c`, `cmd-v`, `cmd-space`, `ctrl-opt-space`, `opt-down`.
  Modifier key-down events (with cumulative flags) are posted before the target
  key and released in reverse after it, so system shortcuts such as `cmd-tab`
  see a real chord. `cmd-tab` is therefore not a `watch` chord: it is own input
  and is ignored by a running `watch`. Repeated identical modifier prefixes
  collapse to one modifier while preserving first-occurrence order.

Names are case-sensitive; an unknown name exits `2`.

### `click <x> <y>`

`x` and `y` are integers in `0..=1000`, normalized over the main display
(`CGMainDisplayID()`, bounds from `CGDisplayBounds`). Each is mapped as

```
pixel = origin + (normalized / 1000) * (extent - 1)
```

so `0` is the left/top edge pixel and `1000` the right/bottom edge pixel of the
main display. Out-of-range or non-integer values exit `2`. The command posts a
mouse-moved, left-mouse-down and left-mouse-up event at that global point. The
down and up events carry click-state field `1` (single click), and all three are
tagged as own events so a running `watch` ignores them.

### `type <text>...`

Joins all remaining arguments with single spaces (`type hello world` types
`hello world`) and posts each Unicode scalar as a tagged keyboard event carrying
its UTF-16 encoding (non-BMP scalars become a surrogate pair) through
`CGEventKeyboardSetUnicodeString`, with a matching key-up. Virtual key code 0 is
used because text travels in the unicode payload. Empty text is a successful
no-op. All scalars, including `\n` and `\t`, travel in the unicode payload.

`watch` re-enables the tap if CoreGraphics delivers a disabled notification
(`kCGEventTapDisabledByTimeout` / `kCGEventTapDisabledByUserInput`). Its
run loop wakes every 50 ms while waiting (`CFRunLoopRunInMode` on the default
mode), checks `getppid()` on each wake, and exits `0` when the parent changes.
The callback is a Blood `@c_fn`; all state is held in an opaque `std.hot` box
passed as `CGEventTapCreate` user info. Output is written unbuffered with libc
`write`; a failed or short write exits immediately.

## Build and layout

From `desktop/`:

```sh
blood check
blood test
blood build --release -o ../.build/bagdesktop
```

The package manifest links `ApplicationServices`, `CoreFoundation`,
`CoreGraphics`, and `ImageIO` and allow-lists every C symbol in `ffi.blood`,
including the callback symbol `bagdesktop_event_callback`. `main` provides
`std.sys.Host`, `Cg`, and `Libc`.

## Source map

* `package.blood` - package, entry `desktop.main`, FFI symbol allow-list, macOS frameworks.
* `ffi.blood` - CoreGraphics/CoreFoundation/libc `extern service` bindings, constants.
* `logic.blood` - pure, unit-tested state machine, argument parsing, key map, UTF-16
  encoding, normalized-coordinate mapping.
* `send.blood` - tagged synthetic event construction and posting.
* `watch.blood` - event tap, run loop, callback, parent-exit watch.
* `frames.blood` - continuous native main-display JPEG capture, capped cadence,
  private atomic latest-file replacement, parent/broken-pipe shutdown.
* `main.blood` - CLI dispatch.
* `logic_tests.blood` - pure-logic tests (`blood test`), including frames path,
  cadence, template, and output-line rules without touching the screen.
