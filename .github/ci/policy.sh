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
# The look of the app, see docs/design-system.md.
app=(ui/*.blood design/kit/*.blood secureform/src/*.blood)
if git grep -nE '0x[0-9A-Fa-f]{6}u32' -- "${app[@]}" ':!design/kit/tokens.blood'; then say "A colour outside design/tone and design/kit/tokens.blood"; fi
if git grep -nP '\bui\.(Style|Font|Color|Box|Insets)\b' -- 'ui/*.blood'; then say "The app describes its own look. Give design/kit the meaning and let it draw"; fi
if git grep -nP 'Font\.(sized|aligned)\([0-9]' -- "${app[@]}"; then say "A text size outside the tokens"; fi
if git grep -nP '\b(label|title): "[^"$]{29,}"|\b(button|link|fact|sheet)\(("[^"]*", )?"[^"$]{29,}"' -- 'ui/*.blood'; then say "A label longer than 28 letters"; fi
if git grep -nP '[\x{1F000}-\x{1FAFF}\x{2600}-\x{26FF}]' -- "${app[@]}" | grep -v '🩸'; then say "A picture character. Use a sign from design/kit"; fi
small=$(sed -n 's/^pub const SMALL: f32 = \([0-9.]*\).*/\1/p' design/tone/tone.blood)
awk -v s="${small:-0}" 'BEGIN { exit !(s >= 13) }' || say "The smallest text is under 13 points"
# Test data is invented, never copied from someone's own machine.
if git grep -nIP 'tail(?!0a1b2c)[0-9a-f]{6}\.ts\.net|@(gmail|icloud|outlook|hotmail)\.com' -- . ':!.github/ci/policy.sh'; then say "A real network name or address"; fi
# The same version everywhere.
v=$(sed -n 's/^ *version: "\(.*\)"/\1/p' package.blood | head -1)
grep -q "<string>$v</string>" Info.plist || say "Info.plist is not at $v"
git grep -hoE 'bloodyagent/[0-9]+\.[0-9]+\.[0-9]+' -- '*.blood' | sort -u | grep -vx "bloodyagent/$v" && say "An old version in a User-Agent" || true
exit $bad
