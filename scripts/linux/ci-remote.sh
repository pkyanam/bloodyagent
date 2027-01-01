#!/usr/bin/env bash
# Runs on the Boat VM inside scripts/linux/ci.sh: build the bundle, run every
# package's tests, then the X11/Wayland UI checks. Exit 0 only when all pass.
set -uo pipefail
export PATH="$HOME/.local/bin:$PATH"
export BLOOD_CC="$HOME/.local/wgpu-native/bin/wgpu-clang"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}"
export BLOODYAGENT_REVISION="${BLOODYAGENT_REVISION:-unknown}"
cd "$HOME/bloodyagent"
STATUS=0
step() { echo; echo "===== $* ====="; }

step "make linux (revision $BLOODYAGENT_REVISION)"
make linux || STATUS=1

if [ "${SKIP_TESTS:-0}" = 0 ]; then
  step "workspace tests: blood test (., mascot, mascot_cg, mascot_draw, ui, desktop, voice, benchmarks, design/kit, design/studio)"
  timeout 2400 blood test || STATUS=1
  step "package tests outside the workspace: secureform, secureform/linux, tests/fake_monid, monid race"
  (cd secureform && timeout 300 blood test) || STATUS=1
  (cd secureform/linux && timeout 600 blood test) || STATUS=1
  (cd tests/fake_monid && blood build -o fake-monid >/dev/null && timeout 300 blood test) || STATUS=1
  if [ -f tests/monid-race.sh ]; then timeout 600 bash tests/monid-race.sh || STATUS=1; fi
else
  step "package tests skipped (--skip-tests)"
fi

step "UI tests on X11 (desktop :0) and headless Wayland (sway)"
mkdir -p .build/linux/out
if timeout 900 bash "$HOME/ui-tests.sh" > .build/linux/out/ui-tests.log 2>&1; then
  echo "ui-tests: OK"
else
  echo "ui-tests: FAILED"; STATUS=1
fi
tail -45 .build/linux/out/ui-tests.log 2>/dev/null || true

echo
echo "REMOTE_STATUS=$STATUS"
exit "$STATUS"
