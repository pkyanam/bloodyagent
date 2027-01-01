#!/usr/bin/env bash
# Check, lint and test each package, keep going after a failure, and write one table.
# Usage: test.sh PACKAGE...
set -uo pipefail
export BLOODYAGENT_HOME="${RUNNER_TEMP:-/tmp}/bloodyagent-ci-home" BLOOD_JOBS="${BLOOD_JOBS:-3}"
mkdir -p "$BLOODYAGENT_HOME"
out="${GITHUB_STEP_SUMMARY:-/dev/stdout}"; logs="${RUNNER_TEMP:-/tmp}/ci-logs"; mkdir -p "$logs"
root="$PWD"; failed=0; whole=1
# The root also tests its workspace members. Keep only the packages this system
# can link, or Linux would try the Mac-only ones. Only on a throwaway CI checkout.
if [ -n "${CI:-}" ] && [ -f workspace.blood ]; then
  keep=; for p in "$@"; do grep -q "\"$p\"" workspace.blood && keep="$keep${keep:+, }\"$p\""; done
  # Lint looks for code nothing uses, so it is only right with every package
  # present. That is the macOS job; what it finds does not depend on the system.
  grep -q "members: \[$keep\]" workspace.blood || for p in $(sed -nE 's#.*members: \[([^]]*)\].*#\1#p' workspace.blood | tr -d '",'); do case " $* " in *" $p "*) ;; *) whole= ;; esac; done
  sed -i.bak -E "s#members: \[[^]]*\]#members: [$keep]#" workspace.blood && rm -f workspace.blood.bak
  # A lock entry no kept package asks for is refused. Drop the lock only when
  # every dependency is a folder in this repository; otherwise it must keep pinning them.
  pinned=; for p in "$@"; do grep -oE 'source: \.[A-Za-z]+' "$p/package.blood" 2>/dev/null | grep -qv 'source: \.Path' && pinned=1; done
  [ -n "$pinned" ] || rm -f package.lock
fi
printf '| Package | Check | Lint | Tests | First problem |\n| --- | --- | --- | --- | --- |\n' >> "$out"
for p in "$@"; do
  [ -f "$root/$p/package.blood" ] || continue
  name="${p//\//-}"; [ "$p" = . ] && name=core
  cd "$root/$p" || exit 1; check=ok; lint=ok; tests=-; why=
  if [ "$p" = . ]; then
    # Tests that start the real program share one build instead of making their own.
    shared="${RUNNER_TEMP:-/tmp}/bloody-test"
    if blood build --release -o "$shared" > "$logs/core-build.txt" 2>&1; then export BLOODYAGENT_CLI="$shared" BLOODYAGENT_TEST_BIN="$shared"; fi
  fi
  [ "$p" = tests/fake_monid ] && blood build -o fake-monid > "$logs/$name-build.txt" 2>&1
  # Testing the root also tests every package listed in workspace.blood.
  steps="check lint test"
  if [ "$p" != . ] && grep -q "\"$p\"" "$root/workspace.blood" 2>/dev/null; then steps="check lint"; tests="with core"; fi
  [ -n "$whole" ] || { steps="${steps/ lint/}"; lint="on macOS"; }
  for step in $steps; do
    log="$logs/$name-$step.txt"
    echo "::group::$name $step"; blood "$step" > "$log" 2>&1; rc=$?; tail -n 60 "$log"; echo "::endgroup::"
    [ "$step" = test ] && tests=$(tr -d '\r' < "$log" | grep -oE 'passed=[0-9]+ failed=[0-9]+' | tail -1)
    if [ $rc -ne 0 ]; then
      failed=1; case $step in check) check=FAILED ;; lint) lint=FAILED ;; test) tests="FAILED ${tests}" ;; esac
      [ -n "$why" ] || why=$(tr -d '\r' < "$log" | grep -m1 -E 'rejected|root cause|^error|^  fail|refused' | cut -c1-160 | tr '|' '/')
      [ $step = check ] && break
    fi
  done
  printf '| %s | %s | %s | %s | %s |\n' "$name" "$check" "$lint" "${tests:--}" "$why" >> "$out"
done
exit $failed
