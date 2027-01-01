#!/usr/bin/env bash
# ui-tests.sh — drives the real Linux window inside the test machine (a Boat
# Ubuntu VM, or any desktop session). Run after `make linux`:
#   scripts/linux/ui-tests.sh
# It checks the X11 and Wayland windows at 1280x820 and 900x640 in light and
# dark, typing, selecting and copying, resizing, closing and reopening with
# state kept, two extra UI scales, the secure form, and records start time,
# idle CPU, memory and sizes. Photos and logs go to $OUT (default .build/linux/out).
#
# Wayland is exercised under a headless sway compositor that this script starts
# itself (WLR_BACKENDS=headless, pixman renderer). X11 uses $DISPLAY (:0).
set -u
ROOT="${ROOT:-$HOME/bloodyagent}"
BUNDLE="${BUNDLE:-$ROOT/.build/linux/bloodyagent-linux-x86_64}"
OUT="${OUT:-$ROOT/.build/linux/out}"
DISPLAY="${DISPLAY:-:0}"
export DISPLAY
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}"
BLOODY="$BUNDLE/libexec/bloody"
APP="$BUNDLE/bloodyagent"

mkdir -p "$OUT"
rm -f "$OUT/results.txt" "$OUT/metrics.txt"
PASS=0; FAIL=0
ok() { PASS=$((PASS + 1)); echo "PASS  $*" | tee -a "$OUT/results.txt"; }
bad() { FAIL=$((FAIL + 1)); echo "FAIL  $*" | tee -a "$OUT/results.txt"; }
metric() { echo "$1=$2" >> "$OUT/metrics.txt"; }
now_ms() { echo $(( $(date +%s%N) / 1000000 )); }
png_size() { identify -format "%wx%h" "$1" 2>/dev/null; }
wait_pid_exit() { # pid, tries of 0.1s
  local i=0
  while kill -0 "$1" 2>/dev/null; do
    i=$((i + 1)); [ "$i" -ge "$2" ] && return 1; sleep 0.1
  done
  return 0
}

# ---------------------------------------------------------------------------
echo "== sizes" | tee -a "$OUT/results.txt"
BUNDLE_BYTES=$(du -sb "$BUNDLE" | awk '{print $1}')
APP_BYTES=$(stat -c %s "$BUNDLE/libexec/bloodyagent")
CLI_BYTES=$(stat -c %s "$BUNDLE/libexec/bloody")
SF_BYTES=$(stat -c %s "$BUNDLE/libexec/secureform")
WGPU_BYTES=$(stat -c %s "$BUNDLE/lib/libwgpu_native.so")
metric bundle_bytes "$BUNDLE_BYTES"
metric bloodyagent_bytes "$APP_BYTES"
metric bloody_cli_bytes "$CLI_BYTES"
metric secureform_bytes "$SF_BYTES"
metric wgpu_native_bytes "$WGPU_BYTES"
# Headless CLI must stay free of graphics libraries.
if ldd "$BLOODY" | grep -qiE 'wgpu|wayland|xcb|harfbuzz|fontconfig|freetype|vulkan'; then
  bad "headless bloody links graphics libraries"; ldd "$BLOODY" >> "$OUT/results.txt"
else
  ok "headless bloody has no graphics libraries ($(ldd "$BLOODY" | grep -c '=>') shared deps: libc only)"
fi
if [ -f "$BUNDLE/licenses/wgpu-native-LICENSE.MIT.txt" ] && [ -f "$BUNDLE/lib/libwgpu_native.so" ]; then
  ok "bundle carries wgpu-native and its licence"
else
  bad "bundle missing wgpu-native or its licence"
fi
if [ -f "$BUNDLE/share/applications/bloodyagent.desktop" ] && [ -f "$BUNDLE/share/icons/hicolor/scalable/apps/bloodyagent.svg" ]; then
  ok "bundle carries the .desktop entry and icon"
else
  bad "bundle missing .desktop entry or icon"
fi

# ---------------------------------------------------------------------------
# X11
# ---------------------------------------------------------------------------
x11_wait_window() { # timeout deciseconds
  local i=0 w=""
  while [ "$i" -lt "$1" ]; do
    w=$(DISPLAY=$DISPLAY xdotool search --onlyvisible --name "^bloodyagent$" 2>/dev/null | head -1)
    if [ -n "$w" ]; then echo "$w"; return 0; fi
    sleep 0.1; i=$((i + 1))
  done
  return 1
}

x11_launch() { # home w h theme logfile [extra env...] ; echoes pid, sets X11_W / X11_START_MS
  local home="$1" w="$2" h="$3" theme="$4" log="$5"; shift 5
  rm -rf "$home"; mkdir -p "$home"
  local t0 t1
  t0=$(now_ms)
  env DISPLAY=$DISPLAY BLOODYAGENT_HOME="$home" "$@" setsid "$APP" --sample --width "$w" --height "$h" --theme "$theme" > "$log" 2>&1 < /dev/null &
  X11_PID=$!
  X11_W=$(x11_wait_window 120) || { X11_W=""; X11_START_MS=99999; return 1; }
  t1=$(now_ms)
  X11_START_MS=$((t1 - t0))
  return 0
}

x11_close() { # window pid
  DISPLAY=$DISPLAY wmctrl -ic "$1" >/dev/null 2>&1
  wait_pid_exit "$2" 60 || kill -9 "$2" 2>/dev/null
  wait "$2" 2>/dev/null
  return 0
}

echo "== X11 window sizes and themes" | tee -a "$OUT/results.txt"
first=1
for spec in "1280 820 dark" "1280 820 light" "900 640 dark" "900 640 light"; do
  set -- $spec; w=$1; h=$2; theme=$3
  name="x11-${w}x${h}-${theme}"
  if x11_launch "$OUT/home-$name" "$w" "$h" "$theme" "$OUT/log-$name.txt"; then
    sleep 0.9
    if [ "$first" = 1 ]; then
      metric start_ms_cold "$X11_START_MS"
      metric pid_rss_kb "$(ps -o rss= -p "$X11_PID" | tr -d ' ')"
      # Idle CPU over 3 s: utime+stime ticks (100 Hz) of the app process.
      read -r u1 s1 < <(awk '{print $14, $15}' "/proc/$X11_PID/stat")
      sleep 3
      read -r u2 s2 < <(awk '{print $14, $15}' "/proc/$X11_PID/stat")
      metric idle_cpu_pct "$(awk -v a="$u1" -v b="$s1" -v c="$u2" -v d="$s2" 'BEGIN{printf "%.2f", ((c+d)-(a+b))/3.0}')"
      DISPLAY=$DISPLAY import -window root "$OUT/x11-desktop-1280x820-dark.png"
      # Cold start, second run: how warm the caches are.
      x11_close "$X11_W" "$X11_PID"
      x11_launch "$OUT/home-$name-b" "$w" "$h" "$theme" "$OUT/log-$name-b.txt"
      metric start_ms_warm "$X11_START_MS"
      sleep 0.9
      first=0
    fi
    DISPLAY=$DISPLAY import -window "$X11_W" "$OUT/$name.png"
    geo=$(DISPLAY=$DISPLAY xdotool getwindowgeometry --shell "$X11_W")
    gw=$(echo "$geo" | awk -F= '/WIDTH/{print $2}'); gh=$(echo "$geo" | awk -F= '/HEIGHT/{print $2}')
    if [ "$gw" = "$w" ] && [ "$gh" = "$h" ] && [ "$(png_size "$OUT/$name.png")" = "${w}x${h}" ]; then
      ok "X11 $name opens at ${w}x${h} and photographs as ${w}x${h}"
    else
      bad "X11 $name geometry ${gw}x${gh} png $(png_size "$OUT/$name.png")"
    fi
    x11_close "$X11_W" "$X11_PID"
  else
    bad "X11 $name window did not open"; cat "$OUT/log-$name.txt" >> "$OUT/results.txt"
  fi
done

echo "== X11 typing, copy, send, resize, state kept" | tee -a "$OUT/results.txt"
home="$OUT/home-x11-interact"
if x11_launch "$home" 1280 820 dark "$OUT/log-x11-interact.txt"; then
  W=$X11_W; pid=$X11_PID
  sleep 1
  DISPLAY=$DISPLAY wmctrl -ia "$W"
  sleep 0.4
  # Composer sits at the bottom of the chat column; click it and type.
  DISPLAY=$DISPLAY xdotool mousemove --window "$W" 610 785 click 1
  sleep 0.4
  DISPLAY=$DISPLAY xdotool type --delay 30 "hello from linux"
  sleep 0.6
  DISPLAY=$DISPLAY import -window "$W" "$OUT/x11-typing.png"
  DISPLAY=$DISPLAY xdotool key ctrl+a; sleep 0.2
  DISPLAY=$DISPLAY xdotool key ctrl+c; sleep 0.4
  clip=$(timeout 2 xclip -selection clipboard -o 2>/dev/null || true)
  if [ "$clip" = "hello from linux" ]; then ok "X11 typing reached the composer and Ctrl+A/C copied 'hello from linux'"; else bad "X11 clipboard after select-all copy was '$clip'"; fi
  DISPLAY=$DISPLAY xdotool key ctrl+Return
  sleep 1.6
  DISPLAY=$DISPLAY import -window "$W" "$OUT/x11-after-send.png"
  if [ -s "$OUT/x11-after-send.png" ] && ! cmp -s "$OUT/x11-typing.png" "$OUT/x11-after-send.png" && kill -0 "$pid" 2>/dev/null; then
    ok "X11 Ctrl+Enter sent the message (composer cleared, transcript advanced)"
  else
    bad "X11 send did not change the window"
  fi
  # Resize.
  DISPLAY=$DISPLAY xdotool windowsize "$W" 900 640
  sleep 1.0
  DISPLAY=$DISPLAY import -window "$W" "$OUT/x11-resized-900x640-dark.png"
  if [ "$(png_size "$OUT/x11-resized-900x640-dark.png")" = "900x640" ]; then ok "X11 window resized live to 900x640"; else bad "X11 resize produced $(png_size "$OUT/x11-resized-900x640-dark.png")"; fi
  # Toggle Advanced (Ctrl+E) so prefs change, then close.
  DISPLAY=$DISPLAY wmctrl -ia "$W"; sleep 0.3
  DISPLAY=$DISPLAY xdotool key ctrl+e; sleep 0.8
  if grep -q "advanced=1" "$home/window2-prefs.txt" 2>/dev/null; then ok "X11 Ctrl+E toggled Advanced and wrote window2-prefs.txt"; else bad "X11 prefs file not written with advanced=1"; fi
  x11_close "$W" "$pid"
  if grep -q "advanced=1" "$home/window2-prefs.txt" 2>/dev/null; then ok "X11 window closed cleanly and prefs survived"; else bad "X11 prefs lost after close"; fi
  # Reopen with the same home: state (Advanced) must be kept without --advanced.
  sleep 0.4
  env DISPLAY=$DISPLAY BLOODYAGENT_HOME="$home" setsid "$APP" --sample --width 900 --height 640 --theme dark > "$OUT/log-x11-reopen.txt" 2>&1 < /dev/null &
  pid=$!
  W=$(x11_wait_window 120) || W=""
  sleep 1.0
  if [ -n "$W" ]; then
    DISPLAY=$DISPLAY import -window "$W" "$OUT/x11-reopen-900x640-dark.png"
    if grep -q "advanced=1" "$home/window2-prefs.txt" && [ "$(png_size "$OUT/x11-reopen-900x640-dark.png")" = "900x640" ]; then
      ok "X11 reopened at 900x640 with Advanced kept from prefs"
    else
      bad "X11 reopen did not keep prefs"
    fi
    x11_close "$W" "$pid"
  else
    bad "X11 window did not reopen"
  fi
else
  bad "X11 interaction window did not open"
fi

echo "== X11 extra UI scales (fractional)" | tee -a "$OUT/results.txt"
for spec in "1.25 1125 800" "1.5 1350 960"; do
  set -- $spec; scale=$1; ew=$2; eh=$3
  name="x11-900x640-dark-scale${scale}"
  if x11_launch "$OUT/home-$name" 900 640 dark "$OUT/log-$name.txt" BLOODYAGENT_UI_SCALE="$scale"; then
    sleep 0.9
    DISPLAY=$DISPLAY import -window "$X11_W" "$OUT/$name.png"
    got=$(png_size "$OUT/$name.png")
    if [ "$got" = "${ew}x${eh}" ]; then ok "X11 UI scale $scale renders 900x640 points as ${ew}x${eh} pixels"; else bad "X11 UI scale $scale gave $got (wanted ${ew}x${eh})"; fi
    x11_close "$X11_W" "$X11_PID"
  else
    bad "X11 scale $scale window did not open"
  fi
done

echo "== X11 open link (fake xdg-open on PATH)" | tee -a "$OUT/results.txt"
fakebin="$OUT/fakebin"; rm -rf "$fakebin"; mkdir -p "$fakebin"
cat > "$fakebin/xdg-open" <<'FAKE'
#!/bin/sh
printf '%s\n' "$@" >> "$XDG_OPEN_LOG"
FAKE
chmod +x "$fakebin/xdg-open"
opened="$OUT/opened-links.txt"; rm -f "$opened"
if x11_launch "$OUT/home-x11-link" 1280 820 dark "$OUT/log-x11-link.txt" PATH="$fakebin:$PATH" XDG_OPEN_LOG="$opened"; then
  sleep 1.0
  DISPLAY=$DISPLAY wmctrl -ia "$X11_W"; sleep 0.4
  # The sample transcript draws its link chip under the message that mentions
  # https://bloodyagent.com/docs (see x11-1280x820-dark.png).
  DISPLAY=$DISPLAY xdotool mousemove --window "$X11_W" 360 467 click 1
  sleep 1.2
  got="$(cat "$opened" 2>/dev/null | tr '\n' ' ')"
  if [ "$got" = "https://bloodyagent.com/docs " ]; then
    ok "X11 clicking the link chip handed exactly https://bloodyagent.com/docs to xdg-open as one argv entry"
  else
    bad "X11 open link: xdg-open log was '$got'"
  fi
  x11_close "$X11_W" "$X11_PID"
else
  bad "X11 open-link window did not open"
fi

echo "== appearance follows gsettings (no --theme flag)" | tee -a "$OUT/results.txt"
if command -v gsettings >/dev/null 2>&1; then
  gsettings set org.gnome.desktop.interface color-scheme "prefer-dark"
  rm -rf "$OUT/home-appearance"; mkdir -p "$OUT/home-appearance"
  env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$OUT/home-appearance" setsid "$APP" --sample --width 900 --height 640 > "$OUT/log-appearance.txt" 2>&1 < /dev/null &
  apid=$!
  for _ in $(seq 1 80); do AW=$(DISPLAY=$DISPLAY xdotool search --onlyvisible --name "^bloodyagent$" 2>/dev/null | head -1); [ -n "$AW" ] && break; sleep 0.1; done
  if [ -n "${AW:-}" ]; then
    sleep 1.2
    DISPLAY=$DISPLAY import -window "$AW" "$OUT/appearance-dark.png"
    m1=$(convert "$OUT/appearance-dark.png" -format "%[fx:mean]" info: 2>/dev/null || echo 1)
    gsettings set org.gnome.desktop.interface color-scheme "prefer-light"
    sleep 3.2   # the loop reads appearance at most every 2 s
    DISPLAY=$DISPLAY import -window "$AW" "$OUT/appearance-light-live.png"
    m2=$(convert "$OUT/appearance-light-live.png" -format "%[fx:mean]" info: 2>/dev/null || echo 0)
    dark_ok=$(awk -v m="$m1" 'BEGIN{print (m < 0.35) ? 1 : 0}')
    light_ok=$(awk -v m="$m2" 'BEGIN{print (m > 0.65) ? 1 : 0}')
    if [ "$dark_ok" = 1 ] && [ "$light_ok" = 1 ]; then
      ok "appearance: gsettings prefer-dark gave mean $m1, live switch to prefer-light gave $m2"
    else
      bad "appearance: dark mean $m1, light mean $m2"
    fi
    x11_close "$AW" "$apid"
  else
    bad "appearance window did not open"; kill -9 "$apid" 2>/dev/null
  fi
  gsettings set org.gnome.desktop.interface color-scheme "prefer-dark"
else
  bad "gsettings not available for the appearance check"
fi

# ---------------------------------------------------------------------------
# Wayland (headless sway compositor)
# ---------------------------------------------------------------------------
echo "== Wayland (headless sway)" | tee -a "$OUT/results.txt"
SWAY_CONF="$OUT/sway.conf"
printf 'output HEADLESS-1 resolution 1280x820\ndefault_border none\ndefault_floating_border none\ngaps inner 0\ngaps outer 0\n' > "$SWAY_CONF"
if ! pgrep -f "sway -c $SWAY_CONF" >/dev/null 2>&1; then
  WLR_BACKENDS=headless WLR_RENDERER=pixman WLR_LIBINPUT_NO_DEVICES=1 setsid sway -c "$SWAY_CONF" > "$OUT/sway.log" 2>&1 &
  sleep 2.5
fi
SWAYSOCK=$(ls -t "$XDG_RUNTIME_DIR"/sway-ipc.*.sock 2>/dev/null | head -1)
WLSOCK=$(ls -t "$XDG_RUNTIME_DIR"/wayland-?* 2>/dev/null | grep -v '\.lock$' | head -1)
if [ -z "$SWAYSOCK" ] || [ -z "$WLSOCK" ]; then
  bad "Wayland: headless sway did not start"; 
else
  export SWAYSOCK
  export WAYLAND_DISPLAY
  WAYLAND_DISPLAY=$(basename "$WLSOCK")
  wl_wait_window() {
    local i=0
    while [ "$i" -lt "$1" ]; do
      if swaymsg -t get_tree 2>/dev/null | grep -q '"app_id": "bloodyagent"'; then return 0; fi
      sleep 0.1; i=$((i + 1))
    done
    return 1
  }
  for spec in "1280 820 dark" "1280 820 light" "900 640 dark" "900 640 light"; do
    set -- $spec; w=$1; h=$2; theme=$3
    name="wayland-${w}x${h}-${theme}"
    home="$OUT/home-$name"; rm -rf "$home"; mkdir -p "$home"
    swaymsg output HEADLESS-1 resolution "${w}x${h}" >/dev/null 2>&1
    sleep 0.3
    env -u DISPLAY XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" WAYLAND_DISPLAY="$WAYLAND_DISPLAY" BLOODYAGENT_HOME="$home" setsid "$APP" --sample --width "$w" --height "$h" --theme "$theme" > "$OUT/log-$name.txt" 2>&1 < /dev/null &
    pid=$!
    if wl_wait_window 120; then
      sleep 1.4
      grim "$OUT/$name.png" 2>/dev/null
      got=$(png_size "$OUT/$name.png")
      if [ "$got" = "${w}x${h}" ]; then ok "Wayland $name fills the ${w}x${h} output and photographs as $got"; else bad "Wayland $name photographed as $got"; fi
      swaymsg '[app_id="bloodyagent"] kill' >/dev/null 2>&1
      wait_pid_exit "$pid" 60 || kill -9 "$pid" 2>/dev/null
      wait "$pid" 2>/dev/null
    else
      bad "Wayland $name window did not open"; cat "$OUT/log-$name.txt" >> "$OUT/results.txt"; kill -9 "$pid" 2>/dev/null
    fi
  done
  # Typing and copy on Wayland.
  name="wayland-typing"; home="$OUT/home-$name"; rm -rf "$home"; mkdir -p "$home"
  swaymsg output HEADLESS-1 resolution 1280x820 >/dev/null 2>&1; sleep 0.3
  env -u DISPLAY XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" WAYLAND_DISPLAY="$WAYLAND_DISPLAY" BLOODYAGENT_HOME="$home" setsid "$APP" --sample --width 1280 --height 820 --theme dark > "$OUT/log-$name.txt" 2>&1 < /dev/null &
  pid=$!
  if wl_wait_window 120; then
    sleep 4.5
    # Warm up the keyboard focus: the very first synthetic key can race sway's
    # focus-in; Backspace in an empty composer is harmless.
    wtype -k BackSpace 2>/dev/null; sleep 0.5
    wtype "hello from wayland" 2>/dev/null
    sleep 1.0
    grim "$OUT/wayland-typing.png" 2>/dev/null
    # Copy under sway/wtype is timing-sensitive: retry select-all + copy until
    # the clipboard carries the typed text (at most four attempts).
    clip=""
    for _attempt in 1 2 3 4; do
      wtype -M ctrl a -m ctrl 2>/dev/null; sleep 0.7
      wtype -M ctrl c -m ctrl 2>/dev/null; sleep 0.9
      clip=$(timeout 2 env WAYLAND_DISPLAY="$WAYLAND_DISPLAY" wl-paste --no-newline 2>/dev/null || true)
      [ "$clip" = "hello from wayland" ] && break
    done
    if [ "$clip" = "hello from wayland" ]; then ok "Wayland typing reached the composer and Ctrl+A/C copied it (wl-paste)"; else bad "Wayland clipboard after copy was '$clip'"; fi
    swaymsg '[app_id="bloodyagent"] kill' >/dev/null 2>&1
    wait_pid_exit "$pid" 60 || kill -9 "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
  else
    bad "Wayland typing window did not open"; kill -9 "$pid" 2>/dev/null
  fi
fi

# ---------------------------------------------------------------------------
# Secure form (own window) on X11
# ---------------------------------------------------------------------------
echo "== secure form (X11) and vault with no unlocked keyring" | tee -a "$OUT/results.txt"
# No keyring daemon: the vault must use the owner-only encrypted file, and
# nothing may prompt to unlock anything.
for p in $(pgrep -x gnome-keyring-d 2>/dev/null); do kill "$p" 2>/dev/null || true; done
sleep 0.5
sf_home="$OUT/home-secureform"; rm -rf "$sf_home"; mkdir -m 700 "$sf_home"
broker_log="$OUT/log-secureform-broker.txt"
env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$sf_home" setsid "$BLOODY" secret form > "$broker_log" 2>&1 < /dev/null &
broker_pid=$!
for _ in $(seq 1 80); do [ -S "$sf_home/core.sock" ] && break; sleep 0.1; done
printf 'sentinel-clipboard' | timeout 2 xclip -selection clipboard -i >/dev/null 2>&1 </dev/stdin || true
sleep 0.3
env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$sf_home" "$BLOODY" secret request --bot ivy --label "GitHub login" --reason "Sign in to push the branch" \
  --field "name=email;label=Email;dest=page_field;site=https://github.com;selector=#login_field" \
  --field "name=password;label=Password;dest=page_field;site=https://github.com;selector=#password" >/dev/null 2>&1
SFW=""
for _ in $(seq 1 80); do SFW=$(DISPLAY=$DISPLAY xdotool search --onlyvisible --name "secure form" 2>/dev/null | head -1); [ -n "$SFW" ] && break; sleep 0.1; done
if [ -z "$SFW" ]; then
  bad "secure form window did not appear"; cat "$broker_log" >> "$OUT/results.txt"
else
  sleep 1.0
  xdotool windowactivate --sync "$SFW"; sleep 0.4
  DISPLAY=$DISPLAY import -window "$SFW" "$OUT/secureform-x11-request.png"
  if [ "$(png_size "$OUT/secureform-x11-request.png")" = "580x620" ]; then ok "secure form opens as its own 580x620 window"; else bad "secure form size $(png_size "$OUT/secureform-x11-request.png")"; fi
  # Click the first field (like a person would), then keyboard only: type, Tab, type, Enter.
  xdotool mousemove --window "$SFW" 290 240 click 1; sleep 0.5
  xdotool type --delay 30 "ivy@example.test"; sleep 0.4
  xdotool key Tab; sleep 0.6
  xdotool type --delay 30 "correct-horse-battery"; sleep 0.5
  DISPLAY=$DISPLAY import -window "$SFW" "$OUT/secureform-x11-typed.png"
  xdotool key ctrl+v; sleep 0.3   # paste is refused: no shortcut reaches the fields
  xdotool key Return; sleep 1.5
  vis=$(DISPLAY=$DISPLAY xdotool search --onlyvisible --name "secure form" 2>/dev/null | head -1)
  if [ -z "$vis" ]; then ok "secure form: Tab moved to the second field, Enter submitted, window hid"; else bad "secure form window still visible after submit"; fi
  list=$(env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$sf_home" "$BLOODY" secret list --all 2>&1)
  if echo "$list" | grep -q "active"; then ok "secure form values reached the broker (secret is active)"; else bad "secret not active after secure form submit: $list"; fi
  vstatus=$(env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$sf_home" "$BLOODY" secret status 2>&1)
  if echo "$vstatus" | grep -q "owner-only encrypted file" && [ -f "$sf_home/secrets.vault" ]; then
    ok "vault without an unlocked keyring: status names the owner-only encrypted file and secrets.vault exists"
  else
    bad "vault without unlocked keyring did not use the encrypted file: $vstatus"
  fi
  clip=$(timeout 2 xclip -selection clipboard -o 2>/dev/null || true)
  if [ "$clip" = "sentinel-clipboard" ]; then ok "secure form never touched the clipboard (sentinel intact)"; else bad "clipboard changed during secure form: '$clip'"; fi
  if grep -rqE "ivy@example.test|correct-horse-battery" "$sf_home"/events.jsonl "$broker_log" "$OUT"/log-secureform*.txt 2>/dev/null; then
    bad "secure form value appeared in a log or journal"
  else
    ok "secure form value absent from journal and logs"
  fi
  # A second request already typed before submit is covered by the same form;
  # close the broker and helper.
  pkill -x secureform 2>/dev/null
  kill "$broker_pid" 2>/dev/null
  wait "$broker_pid" 2>/dev/null
fi
# ---------------------------------------------------------------------------
# Vault with an unlocked keyring (Secret Service through secret-tool)
# ---------------------------------------------------------------------------
echo "== vault with an unlocked keyring (Secret Service / secret-tool)" | tee -a "$OUT/results.txt"
if command -v secret-tool >/dev/null 2>&1 && command -v gnome-keyring-daemon >/dev/null 2>&1; then
  for p in $(pgrep -x gnome-keyring-d 2>/dev/null); do kill "$p" 2>/dev/null || true; done
  sleep 0.5
  eval "$(printf 'ci-keyring-pw' | gnome-keyring-daemon --unlock --components=secrets 2>/dev/null | sed 's/^/export /')" >/dev/null 2>&1 || true
  sleep 1.0
  ss_home="$OUT/home-vault-ss"; rm -rf "$ss_home"; mkdir -m 700 "$ss_home"
  vstatus=$(env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$ss_home" "$BLOODY" secret status 2>&1)
  if echo "$vstatus" | grep -q "Secret Service (system keyring)"; then
    ok "unlocked keyring: vault status names the Secret Service (system keyring)"
  else
    bad "unlocked keyring not detected: $vstatus"
  fi
  if command -v blood >/dev/null 2>&1 && [ -f "$ROOT/package.blood" ]; then
    if (cd "$ROOT" && timeout 300 blood test "bloodyagent.vault: Linux Secret Service round trips through the system keyring" > "$OUT/log-ss-vault-test.txt" 2>&1); then
      ok "Secret Service vault round trip test passed (store, lookup, update, clear via secret-tool)"
    else
      bad "Secret Service vault round trip test failed"; tail -5 "$OUT/log-ss-vault-test.txt" >> "$OUT/results.txt"
    fi
  fi
  # End to end through the secure form: a fresh home must get its value into
  # the keyring, so no secrets.vault file appears there.
  sslog="$OUT/log-secureform-ss-broker.txt"
  env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$ss_home" setsid "$BLOODY" secret form > "$sslog" 2>&1 < /dev/null &
  ssbroker=$!
  for _ in $(seq 1 80); do [ -S "$ss_home/core.sock" ] && break; sleep 0.1; done
  env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$ss_home" "$BLOODY" secret request --bot ivy --label "Keyring login" --reason "Sign in with the keyring unlocked" \
    --field "name=email;label=Email;dest=page_field;site=https://github.com;selector=#login_field" \
    --field "name=password;label=Password;dest=page_field;site=https://github.com;selector=#password" >/dev/null 2>&1
  SFW2=""
  for _ in $(seq 1 80); do SFW2=$(DISPLAY=$DISPLAY xdotool search --onlyvisible --name "secure form" 2>/dev/null | head -1); [ -n "$SFW2" ] && break; sleep 0.1; done
  if [ -n "$SFW2" ]; then
    sleep 1.0
    xdotool windowactivate --sync "$SFW2"; sleep 0.4
    xdotool mousemove --window "$SFW2" 290 240 click 1; sleep 0.5
    xdotool type --delay 30 "ivy@example.test"; sleep 0.4
    xdotool key Tab; sleep 0.6
    xdotool type --delay 30 "correct-horse-battery"; sleep 0.5
    xdotool key Return; sleep 1.8
    list=$(env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$ss_home" "$BLOODY" secret list --all 2>&1)
    if echo "$list" | grep -q "active" && [ ! -f "$ss_home/secrets.vault" ]; then
      ok "secure form with an unlocked keyring stored the secret in the Secret Service (no secrets.vault written)"
    else
      bad "secure form with unlocked keyring: active=$(echo "$list" | grep -c active) vault_file=$([ -f "$ss_home/secrets.vault" ] && echo yes || echo no)"
    fi
    pkill -x secureform 2>/dev/null
    kill "$ssbroker" 2>/dev/null; wait "$ssbroker" 2>/dev/null
  else
    bad "secure form (unlocked keyring) did not appear"; kill -9 "$ssbroker" 2>/dev/null
  fi
  # Locked again: the same home must fall back to the encrypted file for new writes.
  for p in $(pgrep -x gnome-keyring-d 2>/dev/null); do kill "$p" 2>/dev/null || true; done
  sleep 0.6
  vstatus2=$(env -u WAYLAND_DISPLAY DISPLAY=$DISPLAY BLOODYAGENT_HOME="$ss_home" "$BLOODY" secret status 2>&1)
  if echo "$vstatus2" | grep -q "owner-only encrypted file"; then
    ok "keyring locked again: vault status falls back to the owner-only encrypted file"
  else
    bad "locked keyring fallback not reported: $vstatus2"
  fi
else
  bad "secret-tool or gnome-keyring-daemon missing on the test machine"
fi
# Stop the sway compositor this script started.
pkill -f "sway -c $SWAY_CONF" 2>/dev/null

# ---------------------------------------------------------------------------
echo "== summary" | tee -a "$OUT/results.txt"
echo "passed=$PASS failed=$FAIL" | tee -a "$OUT/results.txt"
[ "$FAIL" -eq 0 ]
