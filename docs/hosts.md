# Host boundaries

`platform.blood` defines desktop-specific paths,
commands, permissions and helper transport. `process.blood` and `session.blood`
consume a typed `Host` instead of embedding macOS assumptions.

## Current status

| Platform | Backend | Status |
| --- | --- | --- |
| macOS | Native helpers + `/usr/sbin/screencapture` + `/bin/cat` | Desktop control and teammates |
| Linux (X11/Wayland/Omarchy) | Native CLI and daemon | Headless only. Ubuntu and Arch CLI tested. |
| Windows | None | Explicitly unsupported |
| iOS | None | Explicitly unsupported |
| Android | None | Explicitly unsupported |
| Unknown target | None | Explicitly unsupported |

The desktop capability check `Host.supported()` is true only for `.MacOS`. `capabilities_for(platform)`
returns all-false capabilities for every other platform. Setup fails with an
`IoError` whose path is `unsupported host · <platform> · macOS is the only
implemented backend`; it never falls back to macOS paths, helper names, or
commands. `platform.blood` performs no Linux/Windows/mobile detection beyond
`std.os` target checks, and defines no placeholder backends.

## Host API

- `Platform`: `MacOS`, `Linux`, `Windows`, `Ios`, `Android`, `Unknown`.
- `Host`: `platform`, `home`, `dir`, `support`, `bundle_exe`, `speech_model`.
  `Host.macos(home, dir)` and `host_for(platform, home, dir)` build paths
  without touching the filesystem, so path rules are unit-testable.
- `Capabilities`: `desktop_actions`, `screen_capture`, `key_watch`,
  `panel_stdin`. Transactions check the capability before invoking anything.
- `Helper`: `Desktop`, `Voice`, `Vision`; `Host.helper` resolves
  `dir/bagdesktop`, `dir/bagvoice`, `dir/bagcore` unchanged.
- `Host.worker_candidates` / `Host.model_candidates` return discovery order:
  environment override first, then the bundled speech model and the supported macOS install locations.
  Non-macOS hosts return an empty list. `Host.worker` / `Host.model` pick the
  first existing path.
- `Host.go_marker` is `support/bloodyagent/opencode-go`. `opencode_go(...)` is
  true only when `BLOODYAGENT_BASE_URL` is unset and the marker exists or a
  service was saved with `bloody provider set`.
  `visual_ready(...)` is `go_default || (api_key && model && base_url)`.
- `dispatch`, `capture` and `panel_watch` are the process transport boundary.
  They fail with `unsupported_error` when the host lacks the capability.

macOS values are intentionally unchanged: support root
`~/Library/Application Support`, Hex at `Hex.app/Contents/MacOS/blood-hex`,
speech model `parakeet-unified-en-0.6b-Q8_0.gguf`, marker
`~/Library/Application Support/bloodyagent/opencode-go`, capture
`/usr/sbin/screencapture -x -m -t jpg <file>`, panel watch `/bin/cat` with
inherited stdin, and helper binaries `bagdesktop`, `bagvoice`, `bagcore`.
`session_id` remains `std.sys.Clock.now()` in `session.blood`.

## Transport contracts

The controller expects three kinds of host transport. Future backends must
satisfy these same contracts; no backend is assumed to exist.

1. **Process helpers** (`bagdesktop`, `bagvoice`, `bagcore`): executable files
   beside the controller (or the resolved Hex worker path). Desktop helper
   accepts the existing argv commands and streams newline-delimited events on
   stdout; `watch` sends `ready` then `toggle`, `confirm`, `stop`, `cancel`,
   `pause`. Voice helper streams 321-byte tagged PCM packets to stdout. Vision
   helper accepts `act <frame> <goal> <history> <session_id>` and prints one
   JSON action line. See `desktop/CONTRACT.md` and `voice/CONTRACT.md`.
2. **Screen capture**: given a destination path, produce a JPEG there; failure
   is an `IoError` and the visual step cancels.
3. **Key/panel input**: the panel requires a child whose stdin is inherited and
   whose stdout emits the same line vocabulary as the desktop watch stream.
   Session IDs and JSON event shapes do not change per host.

## Planned host contracts (not implemented)

These are design constraints for future work, not claims of support.

### Linux X11

- Desktop helper: native process using XTest/XInput (or equivalent) for
  `dispatch`, key watch, and pointer events; keep argv and stdout line
  vocabulary identical to `bagdesktop`.
- Capture: helper or library producing the JPEG path; no assumption that
  `/usr/sbin/screencapture` exists.
- Panel stdin: replace `/bin/cat` with the controller owning a pipe or PTY
  directly, or a host-provided watch transport.
- Speech: `bagvoice` equivalent emitting the same 321-byte PCM stream.

### Linux Wayland, including Omarchy

- Wayland forbids arbitrary global input injection. On Omarchy/Hyprland the
  desktop helper must use compositor-supported mechanisms (for example
  Hyprland IPC dispatch and bindings) or the XDG desktop portals:
  `xdg-desktop-portal` RemoteDesktop for input and ScreenCast for capture
  (Hyprland's `xdg-desktop-portal-hyprland` where available), with PipeWire
  frames converted to JPEG.
- Global hotkeys (`toggle`, `confirm`, `stop`, `cancel`) cannot rely on an
  event tap: use compositor keybindings feeding a socket/stdin to the helper,
  or the GlobalShortcuts portal where the compositor implements it.
  Portal permission and session restore flows must be explicit; `check` must
  report unsupported mechanisms instead of pretending success.
- Capture must wait for a portal session and PipeWire stream, then write the
  JPEG path. Portals may show a picker on first use; the controller must treat
  denial as an `IoError`.
- Panel input should be a direct pipe/PTY or compositor IPC, not `/bin/cat`.
- All of the above is unverified on Wayland until implemented and tested.

### Windows

- Helpers as `.exe` processes (same logical names and protocols) beside the
  controller, with Windows discovery paths replacing `HOME`/`Library`.
- Desktop actions via `SendInput`; key watch via a low-level keyboard hook or
  `RegisterHotKey`; capture via a Win32 capture API writing JPEG; panel via
  pipe/console stdin rather than `/bin/cat`. Permissions, focus, and secure
  desktop behavior need explicit checks. Not implemented or verified.

### Restricted mobile backends (iOS, Android)

- Mobile hosts cannot spawn arbitrary helper executables or `/bin/cat`.
  Backends are in-process services behind the same `Host` methods, with no
  helper-path discovery and no desktop assumptions.
- iOS: microphone and speech in-process; capture must use the platform
  screen-recording/broadcast APIs and app sandbox rules; arbitrary cross-app
  input injection is unavailable. Only app-local actions or user-mediated
  extensions can be exposed. Not implemented or verified.
- Android: microphone in-process; screen capture only through a user-granted
  MediaProjection session; desktop-like actions and key observation only
  through an enabled AccessibilityService. No child-process helper contract.
  Not implemented or verified.
- Unsupported capabilities must remain explicit all-false values so the
  controller can report them rather than attempting macOS commands.
