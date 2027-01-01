#!/usr/bin/env bash
# Project rules that a compiler cannot know.
set -euo pipefail
bad=0; say() { echo "::error::$*"; bad=1; }
# The product is 100% Blood. Site scripts, shell and generated docs are the exceptions.
other=$(git ls-files | grep -E '\.(py|rb|rs|go|swift|m|mm|c|cc|cpp|ts|tsx)$' | grep -v '^tests/fake_servers\.py$' || true)
[ -z "$other" ] || say "Files in another language: $other"
# Only style rules may be silenced for the whole repository.
if [ -f blood-lint.json ]; then
  extra=$(jq -r '.allow[]?' blood-lint.json | grep -vxE 'needless_clone|clone_in_loop|redundant_self_copy' || true)
  [ -z "$extra" ] || say "blood-lint.json silences: $extra"
fi
if git grep -nE '^(<<<<<<<|>>>>>>>) ' -- . ':!.github/ci/policy.sh'; then say "Unresolved merge conflict"; fi
if git grep -nIP '/Users/(?!ada/)[a-z]+/' -- '*.blood' '*.html' '*.js' 'docs-site/content/*'; then say "A path from someone's own computer"; fi
# The same version everywhere.
v=$(sed -n 's/^ *version: "\(.*\)"/\1/p' package.blood | head -1)
grep -q "<string>$v</string>" Info.plist || say "Info.plist is not at $v"
git grep -hoE 'bloodyagent/[0-9]+\.[0-9]+\.[0-9]+' -- '*.blood' | sort -u | grep -vx "bloodyagent/$v" && say "An old version in a User-Agent" || true
exit $bad
