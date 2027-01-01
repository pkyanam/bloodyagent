# bloodyagent on Linux (X11 and Wayland)

The pkg/ui window runs on Linux. `make linux` builds a self-contained,
AppImage-style **folder** bundle for the host architecture; nothing needs root.

```
bloodyagent-linux-x86_64/            (or bloodyagent-linux-arm64/)
  bloodyagent                        launcher (sets fonts + LD_LIBRARY_PATH, runs libexec/bloodyagent)
  bloody -> libexec/bloody           headless CLI: libc only, no graphics libraries
  libexec/bloodyagent                the pkg/ui window (Wayland/X11 + wgpu-native Vulkan)
  libexec/bloody                     same headless CLI the app spawns as bagcore
  libexec/bagcore -> bloody
  libexec/secureform                 secure form as its own pkg/ui window
  lib/libwgpu_native.so              wgpu-native v29
  etc/fonts.conf.in                  fontconfig template filled in by the launcher
  share/fonts/                       Inter + JetBrains Mono (SIL OFL 1.1), 20 signs drawn by Lucide (ISC) with the system fonts as fallback
  share/applications/bloodyagent.desktop
  share/icons/hicolor/scalable/apps/bloodyagent.svg
  licenses/                          wgpu-native (MIT + Apache-2.0), Inter/JetBrains Mono (OFL), Lucide (ISC), project LICENSE/NOTICE
  install.sh                         per-user install: ~/.local/bin/bloodyagent + desktop entry + icon (no root)
```

Run `./bloodyagent` (opens the chat window; `--sample` uses built-in sample data),
or `./install.sh` to add it to `~/.local/bin` and the application menu.

## Build

Requirements (Ubuntu 24.04 names; `scripts/linux/vm-provision.sh` installs them):

- Blood 0.0.30 (`package.blood` / `workspace.blood` pin it), clang 19+ (20 here),
  `make`, `curl`, `unzip`.
- pkg/ui's Linux packages: `clang libwayland-dev libxkbcommon-dev libxcb1-dev
  libxcb-randr0-dev libfreetype-dev libharfbuzz-dev libfontconfig-dev pkg-config`
  and a Vulkan driver (`mesa-vulkan-drivers` gives lavapipe when there is no GPU).
- wgpu-native v29 unpacked outside the system paths at `~/.local/wgpu-native`
  (`include/webgpu`, `lib/libwgpu_native.so`) with the `bin/wgpu-clang` wrapper
  from `pkg/ui/README.md`. `vm-provision.sh` writes exactly that wrapper, plus
  `-Wl,-rpath,$ORIGIN/../lib` so the bundle finds its own `lib/`.

```sh
make linux                       # host architecture -> .build/linux/bloodyagent-linux-<arch>/
make linux TARGET=arm64          # ARM64 cross bundle (see below)
make linux-check                 # ui check/lint/test
```

`make linux` runs `scripts/linux/build-bundle.sh`: `panel.main` (the window),
`bloodyagent.main` (the headless CLI), and `secureform_linux.main` (the secure
form) are built and staged with the files above.

### ARM64

`scripts/linux/setup-arm64-cross.sh` (Ubuntu 24.04 x86_64, uses sudo for apt)
adds the arm64 architecture from `ports.ubuntu.com`, installs the cross C
compiler and arm64 desktop development packages, unpacks the aarch64
wgpu-native release into `~/.local/wgpu-native-arm64`, and creates the clang
wrapper `~/.local/arm64-toolchain/bin/wgpu-clang`. Then:

```sh
make linux TARGET=arm64         # -> .build/linux/bloodyagent-linux-arm64/
```

## What lives where

| Concern | Where |
| --- | --- |
| Platform layer (appearance, contrast, motion, window-button side, menus, clipboard, links, file chooser, notifications, font fallbacks, UI scale, XDG paths) | `ui/platform_linux.blood` — pure Blood; every helper runs through `std.sys.Process` with an argv list (never a shell), a timeout, bounded stdout and stdin bytes where needed |
| Hooks in the window | `ui/w2.blood` (`plat_app/pool/drain`, `plat_open_url`, `plat_prefs_path`, `ui scale`), `ui/components.blood` `read_variants`, `ui/main.blood` opens the window by default |
| Build manifest | `ui/package.blood` — no Linux C sources; the product is 100% Blood (`.github/ci/policy.sh`) |
| Vault | `secret_service.blood` + `keychain.blood`: Secret Service through `secret-tool` (value on stdin, never argv; timeout; no unlock prompt) with the owner-only encrypted file as fallback. `bloody` still links only libc/libdl/OpenSSL-at-runtime |
| Secure form | `secureform/linux/` (`secureform_linux` package): own pkg/ui window, masked values kept only in `SecretValue` buffers, no clipboard/undo/a11y path, X11 warning |
| Bundle + launcher + desktop + fonts | `packaging/linux/` |
| Scripts | `scripts/linux/{vm-provision,setup-arm64-cross,build-bundle,ui-tests,ci,ci-remote}.sh` |

Details that differ from macOS:

- **Appearance**: dark/light, contrast and reduce-motion come from the XDG
  desktop portal (`org.freedesktop.appearance` through `gdbus`), then
  `gsettings` (GNOME color-scheme, gtk-theme, high-contrast,
  enable-animations), then `GTK_THEME`; otherwise light. It is read once at
  start and then at most every 2 seconds in the window loop (never from draw,
  never per frame); each reading starts a few short-lived helpers with 700 ms
  timeouts. `--theme dark|light`,
  `--light`, `--dark`, `--contrast`, `--solid`, `--reduced-motion` and
  `BLOODYAGENT_THEME`/`BLOODYAGENT_SOLID`/`BLOODYAGENT_GLASS` still override or
  force values as on macOS.
- **Glass**: pkg/ui has no native window backdrop on Linux, so
  `plat_variants` reports `glass_available = false` and the window paints the
  tokens' solid surface (same path as Reduce Transparency on macOS).
- **Window buttons / decorations**: drawn by the compositor/WM (server-side
  decorations via X11 WM or xdg-decoration; sway/Hyprland draw no titlebar by
  default). `plat_controls_left()` reports Ubuntu-GNOME/Unity/Pantheon's
  left-hand layout vs the right-hand default; pkg/ui's `titlebar_insets()` is
  zero on Linux and `build-bundle.sh`/`w2_top` keep their 52 pt fallback.
- **Menus**: no global menu bar (pkg/ui has none and the layer adds none);
  shortcuts and in-window controls are the menus. `PLAT_MENU_BAR = false`.
- **Clipboard**: `wl-copy`/`wl-paste` on Wayland, `xclip` on X11
  (`plat_clipboard_read/write`); the window's own Ctrl+C/V goes through
  pkg/ui's native Wayland/X11 clipboard. External clipboard tools are optional
  runtime packages.
- **Opening links**: `plat_open_url` accepts only `http(s)://` and `mailto:`,
  refuses control characters, and execs `xdg-open` (then `gio open`) directly,
  never through a shell.
- **File choosing / notifications**: `plat_pick_file` runs `zenity
  --file-selection` then `kdialog`; `plat_notify` runs `notify-send`. Both
  return "unavailable" cleanly when the tool is missing. (pkg/ui's own
  `ui.desktop` is Unsupported on Linux.)
- **Fonts**: the launcher fills `etc/fonts.conf.in` into
  `$XDG_RUNTIME_DIR/bloodyagent-<uid>/fonts.conf` and points `FONTCONFIG_FILE`
  at it: bundled Inter (UI) and JetBrains Mono (code) first, then Cantarell,
  Noto Sans, DejaVu Sans, Liberation Sans / DejaVu Sans Mono, Noto Sans Mono,
  Liberation Mono, then the system config. `BLOODYAGENT_KEEP_FONTCONFIG=1`
  leaves your Fontconfig alone. Licences: `licenses/Inter-OFL.txt`,
  `licenses/JetBrainsMono-OFL.txt`.
- **Scaling**: display scale comes from pkg/ui (X11 `Xft.dpi`, `GDK_SCALE`,
  `QT_SCALE_FACTOR`; Wayland `wp_fractional_scale_v1` + `wp_viewporter`).
  `BLOODYAGENT_UI_SCALE=1.25|1.5|…` (0.5–4.0) adds a fractional app-level
  multiplier through `Window.set_ui_scale`; a 900×640 window is 1125×800 px at
  1.25 and 1350×960 px at 1.5.
- **Paths (XDG Base Directory Specification)**: prefs live in
  `$BLOODYAGENT_HOME/window2-prefs.txt` if set, else
  `$XDG_STATE_HOME/bloodyagent/window2-prefs.txt` (default
  `~/.local/state/bloodyagent/…`). `plat_xdg_dir(0..4)` returns config, data,
  state, cache, runtime (`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`,
  `XDG_CACHE_HOME`, `XDG_RUNTIME_DIR`); variables that are not absolute paths
  are ignored, as the spec requires.

## Secrets

- **Vault backend** (`vault_backend`): explicit `cfg.backend` wins; otherwise
  macOS Keychain on macOS, and on Linux the **Secret Service** when
  `secret-tool` (package `libsecret-tools`) is installed and the session bus
  (`org.freedesktop.secrets`, asked through `gdbus` with read-only queries)
  lists an unlocked persistent collection. A locked keyring, a missing tool or
  a tool that stays silent until the 1.5 s timeout all fall back to the
  **owner-only encrypted file** (AES-256-GCM via OpenSSL libcrypto, 0600 vault
  + key); nothing ever asks to unlock a keyring. Stores put the value on
  `secret-tool store`'s stdin (attributes only in argv); lookups read a bounded
  64 KiB of stdout; clears remove the item. Reads check the keyring first, then
  the file; deletes clear both. All of it is Blood (`secret_service.blood`);
  `ldd libexec/bloody` shows libc only.
- **Secure form** (`secureform/linux`, installed as `libexec/secureform` next
  to `bloody`, which `bloody secret form` already spawns): its own 580×620
  pkg/ui window. Typed values live only in `SecretValue` byte buffers, drawn as
  one dot per character, never placed in a label, log, journal, clipboard or
  undo history; there is no paste/undo/select-all/copy path (Cmd/Ctrl/Alt
  chords are dropped and no toolkit text field or editor is used) and pkg/ui
  Linux has no screen-reader bridge. Buffers are zeroed on submit, cancel and
  exit. On X11 the form prints plainly: "On X11, other programs can watch the
  keyboard. Use a Wayland session for a private form." Tab/Shift+Tab move
  between fields, Enter submits, Escape cancels; closing the window cancels
  nothing and exits the helper (the broker keeps serving; use `bloody secret
  fill`).

## Tests

- `scripts/linux/ui-tests.sh` (inside the Linux machine, after `make linux`):
  X11 1280×820 and 900×640 in dark and light, typing + Ctrl+A/C copy + Ctrl+Enter
  send, live resize, Ctrl+E (Advanced) written to prefs, close and reopen with
  state kept, UI scales 1.25 and 1.5; Wayland under a headless sway compositor
  (started by the script): the same four sizes/themes, `wtype` typing and
  `wl-paste` copy; secure form on X11 (own window, Tab/Enter, clipboard
  sentinel untouched, values absent from journal/logs); sizes, start time,
  idle CPU and RSS. Photos, logs, `results.txt` and `metrics.txt` go to
  `.build/linux/out/`.
- `scripts/linux/ci.sh`: one command on the Mac. Creates one default Boat VM
  (`--no-env`, 7200 s TTL), provisions it, copies the working tree, runs
  `make linux`, every package's tests (`blood test` in the workspace plus
  `secureform`, `secureform/linux`, `fake_monid`, the monid race script) and
  `ui-tests.sh`, downloads `.build/linux/` evidence and deletes the VM.
  `--vm bx_id` reuses a VM you already created; `--keep` leaves it; `--skip-tests`
  skips package tests.

## What has been run

- **Ubuntu 24.04 x86_64 (Boat VM, default size)**: the smallest pkg/ui window
  (the 320×160 counter from pkg/ui's README) ran first, then the bundled
  `bloodyagent` window on X11 (Xorg + openbox) and on Wayland (headless sway 1.9
  with pixman), software Vulkan (lavapipe). Workspace `blood test` 345/345,
  secureform 2/2, secureform/linux 4/4, benchmarks, fake_monid, monid race
  pass. `ui-tests.sh` 25/25 (matrix below). System appearance was also checked
  live without `--theme`: `gsettings set … color-scheme prefer-dark` gave a dark
  window (mean pixel 0.148) and switching to `prefer-light` while it was open
  turned it light (mean 0.919); the XDG portal Settings interface is absent in
  the VM, so the portal path itself was not exercised.
- **Arch Linux container (`archlinux:latest`, clang 23.1.7)**: `make linux`
  builds the bundle with Arch's clang and libraries; workspace `blood test`
  345/345 and secureform/linux 4/4 pass; the Arch-built bundle opens its
  1280×820 window on X11 (`arch-x11-1280x820-dark-fonts.png`). A bare Arch
  container has no fonts: with zero system fonts, symbol glyphs (chevrons,
  bullets) render as tofu; installing `ttf-dejavu` (or `noto-fonts`, which
  Omarchy desktops have) fixes it. Not tested: the Hyprland compositor session
  (Omarchy's Wayland side) — Wayland itself was verified under sway on Ubuntu.
- **ARM64**: cross-built with `make linux TARGET=arm64` (aarch64 ELF bundle,
  RUNPATH `$ORIGIN/../lib`, NEEDED lists wayland/xcb/wgpu/harfbuzz/fontconfig/
  freetype/libc). The ARM64 CLI runs under qemu-user; the ARM64 window was not
  run to completion under qemu-user (too slow / no frame in 60 s), so ARM64
  runtime is unverified on hardware.

## Limits found (also see docs/hosts.md)

- pkg/ui 0.0.30 Linux: no screen-reader bridge (`UI_LINUX_A11Y_ENABLED = 0`),
  no input method under Wayland, no horizontal scrolling, triangle edges not
  antialiased, no `Shadow`/vibrancy, no native menus or app-defined global
  shortcuts; `Window.screenshot` saves PNGs only in headless renders, so window
  photos are taken with `import` (X11) and `grim` (Wayland).
- Software Vulkan (lavapipe): ~0.4 s to first window, ~197 MB RSS (wgpu-native
  also reserves its fixed 128 MiB device + 64 MiB staging blocks; build it from
  source with `MemoryUsage` hints to shrink that), 0.0 % idle CPU; frames are
  fine for typing/scrolling.
- Clipboard, file chooser and notifications depend on optional desktop tools
  (`wl-clipboard` or `xclip`, `zenity`/`kdialog`, `notify-send`); the app runs
  without them and reports unavailable.
- The window is still the existing ui2 design (design lead replacing it in
  parallel); visual issues seen at 900×640 (details drawer overlaying chat,
  header pill overlapping scrolled text, composer without bottom padding over
  the last card) are reported, not restyled here.
- Symbol/emoji glyphs (chevrons, check, bullet) and any non-Latin script
  depend on a system fallback font: the bundle's Inter and JetBrains Mono
  cover UI and code text only. Desktops ship fonts; a bare Arch container
  needs `ttf-dejavu` or `noto-fonts`.
- Not tested: Hyprland/Omarchy compositor session on real hardware (Arch was
  tested in a container: build + tests + X11 window with Arch libraries);
  ARM64 runtime (build + CLI under qemu-user only); secure form on Wayland
  (only X11, where the warning appears); real HiDPI monitors (fractional
  scaling verified via `BLOODYAGENT_UI_SCALE`); portals on GNOME/KDE
  (appearance falls back to gsettings/GTK_THEME/env).
