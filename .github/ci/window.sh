#!/usr/bin/env bash
# Opens the real Linux window on a virtual screen and looks at what it drew.
# Needs scripts/linux/vm-provision.sh and `make linux` first. Usage: window.sh OUT
set -uo pipefail
out="$1"; mkdir -p "$out"; bad=0
say() { echo "::error::$*"; bad=1; }
arch=$(uname -m); [ "$arch" = aarch64 ] && arch=arm64
app="$PWD/.build/linux/bloodyagent-linux-$arch"
base=$(mktemp -d); export HOME="$base/home" BLOODYAGENT_HOME="$base/team" XDG_RUNTIME_DIR="$base/run"
mkdir -p "$HOME" "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"
# A model address nobody answers, so no test can reach a real one.
export BLOODYAGENT_BASE_URL=http://127.0.0.1:9/v1 BLOODYAGENT_API_KEY=x BLOODYAGENT_MODEL=local-test
Xvfb :77 -screen 0 1280x820x24 > "$out/xvfb.txt" 2>&1 & screen=$!
export DISPLAY=:77; unset WAYLAND_DISPLAY; sleep 2
"$app/bloody" agent add ivy "Sorts mail and drafts replies" > /dev/null || say "The core did not start"

# shot NAME FLAGS...: opens the window, photographs the screen, closes it.
shot() {
  local name=$1 colours pid; shift
  "$app/bloodyagent" "$@" > "$out/$name.txt" 2>&1 & pid=$!
  sleep 6
  if ! kill -0 "$pid" 2>/dev/null; then say "$name: the window closed by itself"; tail -n 20 "$out/$name.txt"; return; fi
  import -window root "$out/$name.png" || say "$name: no picture"
  kill "$pid"; wait "$pid" 2>/dev/null
  # An empty or black window has only a few colours; text and a mascot have many.
  colours=$(identify -format %k "$out/$name.png" 2>/dev/null || echo 0)
  echo "$name: $colours colours"
  [ "$colours" -gt 200 ] || say "$name: the window looks empty ($colours colours)"
}
shot dark --dark --width 1280 --height 820
shot light --light --width 900 --height 640
shot settings --light --width 1280 --height 820 --steps settings
"$app/bloody" core stop > /dev/null 2>&1
kill "$screen"; rm -rf "$base"
exit $bad
