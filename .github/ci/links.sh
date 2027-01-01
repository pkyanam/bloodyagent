#!/usr/bin/env bash
# Every root-relative link in the site leads to a file.
set -euo pipefail
cd site; bad=0
while IFS=: read -r file url; do
  p=".${url%%[?#]*}"; q="${p%/}"
  [ -f "$p" ] || [ -f "$q/index.html" ] || [ -f "$q.html" ] || [ "$url" = /docs.md ] || [ "$url" = /bloodyagent-source.zip ] || { echo "::error file=site/$file::Broken link $url"; bad=1; }
done < <(grep -roE --include='*.html' '(href|src)="/[^"/][^"]*"' . | sed -E 's/^\.\/([^:]+):(href|src)="([^"]*)"$/\1:\3/' | sort -u)
exit $bad
