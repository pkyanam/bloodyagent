#!/bin/bash
# Compare command output and exit codes of two bloody binaries (for example the
# previous build and the core-backed build). Each command runs in its own fresh
# sandbox; timestamps and sandbox paths are normalised before diffing.
#   tests/compare-core.sh OLD_BIN NEW_BIN
set -u
old_bin=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
new_bin=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
work=$(mktemp -d /private/tmp/bloody-compare.XXXXXX)
trap 'rm -rf "$work"' EXIT

run_one() {
  bin=$1 out=$2
  : > "$out"
  n=0
  sandbox="$work/run"
  rm -rf "$sandbox"
  mkdir -p "$sandbox/home" "$sandbox/tmp"
  mkdir -p "$sandbox/home/Library/Application Support/bloodyagent"
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    case "$line" in \#*) continue;; esac
    n=$((n+1))
    {
      echo "### $n: $line"
      (
        cd "$sandbox" || exit 99
        eval "set -- $line"
        env -i HOME="$sandbox/home" BLOODYAGENT_HOME="$sandbox/home/team" PATH=/usr/bin:/bin:/usr/sbin:/sbin \
          TMPDIR="$sandbox/tmp" LANG=en_US.UTF-8 BLOODYAGENT_BASE_URL=http://127.0.0.1:1 \
          BLOODYAGENT_MODEL=invalid BLOODYAGENT_API_KEY=TEST_ONLY "$bin" "$@" \
          > "$sandbox/stdout" 2> "$sandbox/stderr"
        echo "exit=$?"
      )
      sed -e "s#$sandbox#<T>#g" -e 's/"at":[0-9]*/"at":0/g' -e 's/"elapsed_ms":[0-9]*/"elapsed_ms":0/g' \
        -e 's/"startedAt":[0-9]*/"startedAt":0/g' "$sandbox/stdout"
      if [ -s "$sandbox/stderr" ]; then echo "--- stderr"; sed -e "s#$sandbox#<T>#g" "$sandbox/stderr"; fi
    } >> "$out" 2>&1
  done < "$work/commands.txt"
}

cat > "$work/commands.txt" <<'CMDS'
agent list
agent add ivy Designer
agent add ivy Again
agent edit ivy ivy2 Design-lead Reviews-interfaces
agent use ivy2
agent list
memory set ivy2 color blue
memory set shared global yes
memory list ivy2
memory list shared
memory list nope
memory forget ivy2 color
memory list ivy2
routine every daily ivy2 86400 "Today's summary"
routine on notify atlas update "What changed?"
routine list
emit update
pending
handoff ivy2 atlas "Review it"
pending
approve 999
deny 999
chat ivy2 "Hello"
post ivy2 "Posted note"
chat nope "Hi"
history ivy2
ask codex nope "x"
ask claude nope "x"
daemon --once
routine remove daily
routine list
pending
replay
provider
CMDS

run_one "$old_bin" "$work/old.txt" >/dev/null 2>&1
run_one "$new_bin" "$work/new.txt" >/dev/null 2>&1
if diff -u "$work/old.txt" "$work/new.txt" > "$work/diff.txt"; then
  echo "outputs match ($(grep -c '^### ' "$work/old.txt") commands)"
  exit 0
fi
echo "outputs differ:"
cat "$work/diff.txt"
exit 1
