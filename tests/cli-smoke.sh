#!/bin/sh
# Run after make cli, or pass a downloaded executable as the first argument.
set -eu
cli=${1:-./dist/bloody}
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
export HOME="$sandbox" BLOODYAGENT_HOME="$sandbox/team"
export BLOODYAGENT_BASE_URL=http://127.0.0.1:1 BLOODYAGENT_MODEL=invalid BLOODYAGENT_API_KEY=TEST_ONLY
"$cli" agent add ivy Designer
"$cli" agent use ivy
"$cli" routine every daily ivy 86400 "Today's summary"
"$cli" routine on notify atlas update "What changed?"
"$cli" emit update
"$cli" handoff ivy atlas 'Review it'
"$cli" pending
"$cli" chat ivy '/computer Read the highlighted paragraph'
"$cli" approve 7
if "$cli" approve 7; then exit 7; fi
"$cli" agent look ivy '1-492*1' >/dev/null
test "$("$cli" agent mascot ivy --svg --state waiting --size 32 | grep -c '<svg')" -eq 1
test "$("$cli" agent mascot ivy --svg --state waiting --size 64 --style b --theme dark --phase 2 | grep -c '<svg')" -eq 1
test "$("$cli" agent mascot ivy --svg --state working --size 64 --style c --phase 4 | grep -c '<svg')" -eq 1
test "$("$cli" agent mascot ivy | grep -c 'look 1-492\*1')" -eq 1
test "$("$cli" agent mascot ivy | grep -c 'style glassware')" -eq 1
for n in $(seq 1 16); do "$cli" memory set ivy "n$n" "marker$n" >/dev/null & done
wait
test "$("$cli" memory list ivy | wc -l)" -eq 16
for n in $(seq 1 4);do "$cli" daemon --once & done
wait
test "$("$cli" replay | grep -c '"kind":"claim"')" -eq 2
test "$("$cli" replay | grep -c '"kind":"error"')" -eq 2
test "$("$cli" pending | wc -l)" -eq 0
mkdir -p "$HOME/.local/bin"
cat > "$HOME/.local/bin/codex" <<'V'
#!/bin/sh
test -z "$BLOODYAGENT_API_KEY" || exit 2
test -z "$BLOODYAGENT_HOME" || exit 2
cat | grep -q 'marker8' && echo "test-passed"
V
chmod +x "$HOME/.local/bin/codex"
cp "$HOME/.local/bin/codex" "$HOME/.local/bin/grok"
"$cli" ask codex ivy 'Question' | grep test-passed
"$cli" ask grok ivy 'Question' | grep test-passed
"$cli" core stop >/dev/null 2>&1 || true
echo 'verified'
