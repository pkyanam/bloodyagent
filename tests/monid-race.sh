#!/usr/bin/env bash
# Two bots at once: two `bloody monid run` processes race for one shared day
# limit against the fake Monid server on loopback. No real Monid endpoint or
# key is used. Usage: bash tests/monid-race.sh [BLOOD_BIN]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLOOD="${1:-${BLOOD:-blood}}"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/bloodyagent-race.XXXXXX")"
SRV_PID=""
cleanup() { if [[ -n "$SRV_PID" ]]; then kill "$SRV_PID" 2>/dev/null || true; fi; rm -rf "$TMP"; }
trap cleanup EXIT
(cd "$ROOT/tests/fake_monid" && "$BLOOD" build -o "$TMP/fake-monid" >/dev/null)
(cd "$ROOT" && "$BLOOD" build --release -o "$TMP/bloody" >/dev/null)
PORT=$(( 22000 + (RANDOM % 20000) ))
"$TMP/fake-monid" --port "$PORT" >/dev/null 2>&1 &
SRV_PID=$!
READY=0
for _ in $(seq 1 80); do
  if curl -s --max-time 1 "http://127.0.0.1:$PORT/__stats" | grep -q '"runs"'; then READY=1; break; fi
  sleep 0.05
done
if [[ "$READY" != "1" ]]; then echo "FAIL: fake Monid server did not start on port $PORT" >&2; exit 1; fi
export BLOODYAGENT_HOME="$TMP/home" BLOODYAGENT_MONID_API_BASE="http://127.0.0.1:$PORT"
# A test key through the env override, so no keychain entry is written by this test.
export MONID_API_KEY="test-key-monid-123"
mkdir -p "$TMP/home" && chmod 700 "$TMP/home"
"$TMP/bloody" monid limits --call 0.05 --day 0.015 --bot-default 1.00 >/dev/null
# Both runs start at the same instant. Each costs $0.01; the shared day limit is $0.015.
"$TMP/bloody" monid run fake /slow --bot atlas --input '{"race":1}' --json > "$TMP/a.json" 2>&1 &
A=$!
"$TMP/bloody" monid run fake /slow --bot ivy --input '{"race":2}' --json > "$TMP/b.json" 2>&1 &
B=$!
wait "$A" || true
wait "$B" || true
A_STATUS=$(grep -o '"status":"[a-z_]*"' "$TMP/a.json" | head -1 | cut -d'"' -f4 || true)
B_STATUS=$(grep -o '"status":"[a-z_]*"' "$TMP/b.json" | head -1 | cut -d'"' -f4 || true)
ATTEMPTS=$(curl -s "http://127.0.0.1:$PORT/__stats" | grep -o '"fake/slow":[0-9]*' | grep -o '[0-9]*$' || echo 0)
echo "race: atlas=${A_STATUS:-?} ivy=${B_STATUS:-?} server_attempts=${ATTEMPTS:-0}"
if [[ "${ATTEMPTS:-0}" == "1" ]] && { [[ "$A_STATUS" == "completed" && "$B_STATUS" == "stopped" ]] || [[ "$A_STATUS" == "stopped" && "$B_STATUS" == "completed" ]]; }; then
  echo "ok: one bot ran, the other was stopped by the shared day limit"; exit 0
fi
echo "FAIL: the two bots were both allowed or neither ran" >&2
cat "$TMP/a.json" "$TMP/b.json" >&2
exit 1
