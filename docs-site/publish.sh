#!/usr/bin/env bash
# Copy a built docs site into site/ without touching files this target did not write.
set -euo pipefail
src=${1:?usage: publish.sh OUT SITE MANIFEST}
dest=${2:?usage: publish.sh OUT SITE MANIFEST}
manifest=${3:?usage: publish.sh OUT SITE MANIFEST}

for need in docs/index.html assets llms.txt llms-full.txt; do
  if [ ! -e "$src/$need" ]; then echo "docs: $src/$need is missing; build failed?" >&2; exit 1; fi
done
mkdir -p "$dest" "$(dirname "$manifest")"
touch "$manifest"
prev=$(mktemp)
new=$(mktemp)
trap 'rm -f "$prev" "$new"' EXIT
cp "$manifest" "$prev"

( cd "$src" && find docs assets -type f ! -name '.*' -print; printf '%s\n' llms.txt llms-full.txt ) | sort > "$new"

# Never overwrite an asset in site/assets that a previous docs build did not write.
while IFS= read -r rel; do
  case "$rel" in assets/*) ;; *) continue ;; esac
  if [ -e "$dest/$rel" ] && ! grep -qxF "$rel" "$prev"; then
    echo "docs: refusing to overwrite $dest/$rel (not written by a previous docs build)" >&2
    exit 1
  fi
done < "$new"

# Remove files from the previous docs build that are no longer produced.
while IFS= read -r rel; do
  [ -n "$rel" ] || continue
  if ! grep -qxF "$rel" "$new"; then rm -f "$dest/$rel"; fi
done < "$prev"

# Prune directories that only held docs files.
while IFS= read -r rel; do
  [ -n "$rel" ] || continue
  dir=$(dirname "$rel")
  case "$dir" in docs|docs/*|assets/search|assets/search/*) rmdir -p "$dest/$dir" 2>/dev/null || true ;; esac
done < "$prev"

# Copy the new build.
while IFS= read -r rel; do
  [ -n "$rel" ] || continue
  mkdir -p "$dest/$(dirname "$rel")"
  cp "$src/$rel" "$dest/$rel"
done < "$new"

cp "$new" "$manifest"
echo "docs: copied $(wc -l < "$new" | tr -d ' ') files from $src into $dest"
