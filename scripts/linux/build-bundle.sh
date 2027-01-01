#!/usr/bin/env bash
# Builds the self-contained Linux bundle for the window app (AppImage-style folder).
# Usage: scripts/linux/build-bundle.sh [--out DIR] [--debug]
# Needs: Blood 0.0.30, clang 19+, a Vulkan driver and the pkg/ui Linux development
# packages (see pkg/ui/README.md), and wgpu-native v29 unpacked at $WGPU_PREFIX
# (default ~/.local/wgpu-native) with its bin/wgpu-clang wrapper, or BLOOD_CC set.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

WGPU_PREFIX="${WGPU_PREFIX:-$HOME/.local/wgpu-native}"
ARCH="$(uname -m)"
case "$ARCH" in x86_64|amd64) ARCH=x86_64 ;; aarch64|arm64) ARCH=arm64 ;; *) echo "unsupported machine $ARCH" >&2; exit 1 ;; esac
OUT="${OUT:-$ROOT/.build/linux}"
NAME="bloodyagent-linux-$ARCH"
PROFILE=--release
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --debug) PROFILE=; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [ -z "${BLOOD_CC:-}" ]; then
  if [ -x "$WGPU_PREFIX/bin/wgpu-clang" ]; then
    export BLOOD_CC="$WGPU_PREFIX/bin/wgpu-clang"
  else
    echo "build-bundle: set BLOOD_CC to the wgpu-clang wrapper (see pkg/ui/README.md) or unpack wgpu-native v29 at $WGPU_PREFIX" >&2
    exit 1
  fi
fi
if [ ! -f "$WGPU_PREFIX/lib/libwgpu_native.so" ]; then
  echo "build-bundle: $WGPU_PREFIX/lib/libwgpu_native.so missing (wgpu-native v29)" >&2
  exit 1
fi

BUNDLE="$OUT/$NAME"
STAGE="$OUT/.stage-$NAME"
rm -rf "$STAGE" "$BUNDLE"
mkdir -p "$STAGE/libexec" "$STAGE/lib" "$STAGE/etc" "$STAGE/share/fonts" \
  "$STAGE/share/applications" "$STAGE/share/icons/hicolor/scalable/apps" "$STAGE/licenses"
export BLOOD_JOBS="${BLOOD_JOBS:-2}"

echo "[bundle] window app (panel.main)"
(cd ui && blood build $PROFILE -o "$STAGE/libexec/bloodyagent")

echo "[bundle] headless CLI (bloodyagent.main -> libexec/bloody)"
blood build $PROFILE --opt z -o "$STAGE/libexec/bloody"
ln -s bloody "$STAGE/libexec/bagcore"   # the window looks for bagcore beside itself
ln -s libexec/bloody "$STAGE/bloody"

if [ -f secureform/linux/package.blood ]; then
  echo "[bundle] secure form window"
  (cd secureform/linux && blood build $PROFILE -o "$STAGE/libexec/secureform")
fi

cp -L "$WGPU_PREFIX/lib/libwgpu_native.so" "$STAGE/lib/"   # real file, not a symlink
cp -R packaging/linux/fonts/. "$STAGE/share/fonts/"
cp packaging/linux/fonts.conf.in "$STAGE/etc/fonts.conf.in"
cp packaging/linux/bloodyagent.desktop "$STAGE/share/applications/bloodyagent.desktop"
cp artwork/bloodyagent.svg "$STAGE/share/icons/hicolor/scalable/apps/bloodyagent.svg"
if [ -f packaging/linux/icons/bloodyagent.png ]; then
  mkdir -p "$STAGE/share/icons/hicolor/256x256/apps"
  cp packaging/linux/icons/bloodyagent.png "$STAGE/share/icons/hicolor/256x256/apps/bloodyagent.png"
fi
cp -R packaging/linux/licenses/. "$STAGE/licenses/"
cp LICENSE NOTICE "$STAGE/licenses/"
cp packaging/linux/bloodyagent "$STAGE/bloodyagent"
cp packaging/linux/install.sh "$STAGE/install.sh"
chmod +x "$STAGE/bloodyagent" "$STAGE/install.sh"
printf '%s\n' "${BLOODYAGENT_REVISION:-$(git rev-parse --short HEAD 2>/dev/null || echo unknown)}" > "$STAGE/share/bloodyagent-revision.txt"

mv "$STAGE" "$BUNDLE"
echo "[bundle] $BUNDLE"
du -sh "$BUNDLE" | awk '{print "[bundle] size " $1}'
