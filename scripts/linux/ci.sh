#!/usr/bin/env bash
# ci.sh — one command to check bloodyagent's Linux app on a fresh Boat VM.
#
# Creates ONE default-size sandbox (no environment secrets, 2 h auto-stop),
# provisions the build tools (clang-20, Blood 0.0.30, wgpu-native v29, the
# pkg/ui Linux packages, sway/wtype for Wayland, gnome-keyring), copies this
# working tree, builds the bundle (`make linux`), runs every package's tests,
# drives the real X11 and Wayland windows (photos, typing, copy, resize,
# close/reopen, scales, secure form, metrics), downloads .build/linux/out and
# the logs, then deletes the VM (also on failure). Spend stays well under $1.
#
# Usage: scripts/linux/ci.sh [--keep] [--vm bx_id] [--skip-tests]
#   --keep        do not delete the VM at the end (then delete it yourself)
#   --vm bx_id    reuse an existing VM you created (never deleted by --keep-less runs you did not create)
#   --skip-tests  skip the package test suites, run only build + UI checks
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
KEEP=0; VM=""; SKIP_TESTS=0
while [ $# -gt 0 ]; do
  case "$1" in
    --keep) KEEP=1; shift ;;
    --vm) VM="${2:-}"; shift 2 ;;
    --skip-tests) SKIP_TESTS=1; shift ;;
    *) echo "ci.sh: unknown argument $1" >&2; exit 2 ;;
  esac
done
OUT="$ROOT/.build/linux"
LOGS="$OUT/logs"
mkdir -p "$LOGS"
say() { echo "[ci] $*"; }
REV="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

CREATED=0
delete_vm() {
  [ -n "$VM" ] || return 0
  say "deleting VM $VM"
  boat delete "$VM" --yes >/dev/null 2>&1 || true
  if boat list --all 2>/dev/null | grep -q "\"$VM\""; then
    say "WARNING: $VM still listed after delete"
  else
    say "VM $VM is gone (confirmed with boat list --all)"
  fi
}
cleanup() {
  if [ "$CREATED" = 1 ]; then
    if [ "$KEEP" = 0 ]; then delete_vm; else say "keeping VM $VM (--keep); remember: boat delete $VM --yes"; fi
  fi
}
trap cleanup EXIT

if [ -z "$VM" ]; then
  say "creating Boat VM (default size, --no-env, 2 h auto-stop)"
  VM=$(boat new --no-env --ttl 7200 --type default --name "bloodyagent-linux-ci-$(date +%H%M%S)" --json 2>/dev/null | python3 -c '
import sys, json
for line in sys.stdin:
    try: e = json.loads(line)
    except Exception: continue
    if e.get("event") == "created" and e.get("id"):
        print(e["id"]); break
')
  [ -n "$VM" ] || { echo "ci.sh: could not create a VM" >&2; exit 1; }
  CREATED=1
  say "VM $VM created; waiting for ready"
  for _ in $(seq 1 90); do
    st=$(boat info "$VM" --json 2>/dev/null | python3 -c 'import sys,json
try: print(json.load(sys.stdin).get("sandbox",{}).get("state",""))
except Exception: print("")')
    [ "$st" = "ready" ] && break
    sleep 2
  done
fi
say "VM $VM ready; revision $REV"

# Give the sandbox our scripts, provision it, then copy the working tree.
say "provisioning VM (clang-20, Blood 0.0.30, wgpu-native v29, desktop tools)"
boat files put "$VM" "$ROOT/scripts/linux/vm-provision.sh" /home/user/vm-provision.sh >/dev/null || { echo "ci.sh: upload failed" >&2; exit 1; }
if ! boat ssh "$VM" 'CLONE=0 bash /home/user/vm-provision.sh > /home/user/provision.log 2>&1; echo PROVISION_EXIT=$?; tail -3 /home/user/provision.log' < /dev/null 2>&1 | tee "$LOGS/provision.log" | grep -q 'PROVISION_EXIT=0'; then
  echo "ci.sh: provisioning failed; see $LOGS/provision.log" >&2; exit 1
fi
say "copying working tree to the VM"
boat push "$VM" "$ROOT" --to /home/user/bloodyagent >/dev/null 2>&1 || { echo "ci.sh: boat push failed" >&2; exit 1; }

# Remote pipeline. Output goes to files so a lingering helper cannot hold ssh open.
say "building bundle (make linux), running tests and UI checks on the VM"
boat files put "$VM" "$ROOT/scripts/linux/ui-tests.sh" /home/user/ui-tests.sh >/dev/null || exit 1
boat files put "$VM" "$ROOT/scripts/linux/ci-remote.sh" /home/user/ci-remote.sh >/dev/null || exit 1
boat ssh "$VM" "BLOODYAGENT_REVISION=$REV SKIP_TESTS=$SKIP_TESTS bash /home/user/ci-remote.sh > /home/user/ci-remote.log 2>&1; echo REMOTE_EXIT=\$? >> /home/user/ci-remote.log" < /dev/null >/dev/null 2>&1 || true

say "downloading results"
boat ssh "$VM" 'tar -C /home/user -czf /tmp/ci-results.tgz ci-remote.log provision.log -C /home/user/bloodyagent/.build/linux out 2>/dev/null' < /dev/null >/dev/null 2>&1 || true
rm -rf "$OUT/out" "$LOGS/ci-remote.log"
boat files get "$VM" /tmp/ci-results.tgz "$OUT/ci-results.tgz" >/dev/null 2>&1 && tar -xzf "$OUT/ci-results.tgz" -C "$OUT" ci-remote.log provision.log out 2>/dev/null || true
[ -f "$OUT/ci-remote.log" ] && cp -f "$OUT/ci-remote.log" "$LOGS/ci-remote.log"
[ -f "$OUT/provision.log" ] && cp -f "$OUT/provision.log" "$LOGS/provision.log"
[ -f "$OUT/out/results.txt" ] && cp -f "$OUT/out/results.txt" "$OUT/results.txt"
[ -f "$OUT/out/metrics.txt" ] && cp -f "$OUT/out/metrics.txt" "$OUT/metrics.txt"

say "VM usage:"
boat usage "$VM" --json 2>/dev/null | tee "$LOGS/usage.json" | python3 -c 'import sys,json
try:
    u=json.load(sys.stdin); print("  seconds=%s dollars=%.5f" % (u.get("seconds"), u.get("dollars", 0.0)))
except Exception: pass' || true

echo "----- remote log (tail) -----"
tail -30 "$OUT/ci-remote.log" 2>/dev/null || true
echo "----- UI results -----"
cat "$OUT/results.txt" 2>/dev/null || echo "(no ui results downloaded)"
echo "----- metrics -----"
cat "$OUT/metrics.txt" 2>/dev/null || true
if grep -q "REMOTE_EXIT=0" "$OUT/ci-remote.log" 2>/dev/null; then
  say "RESULT: all remote steps passed"
  exit 0
else
  say "RESULT: remote steps reported a failure (see .build/linux/logs/)"
  exit 1
fi
