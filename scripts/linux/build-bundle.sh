#!/usr/bin/env bash
# Builds the self-contained Linux bundle for the window app (AppImage-style folder).
# Usage: scripts/linux/build-bundle.sh [--out DIR] [--debug]
# Needs: Blood 0.0.30, clang 19+, a Vulkan driver and the pkg/ui Linux development
# packages (see pkg/ui/README.md), and wgpu-native v29 unpacked at $WGPU_PREFIX
# (default ~/.local/wgpu-native) with its bin/wgpu-clang wrapper, or BLOOD_CC set.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

# wgpu-native prefix: $WGPU_PREFIX, or the parent of $BLOOD_CC's bin/ (the
# pkg/ui wrapper convention), or ~/.local/wgpu-native.
if [ -z "${WGPU_PREFIX:-}" ]; then
  if [ -n "${BLOOD_CC:-}" ] && [ -x "$BLOOD_CC" ]; then
    WGPU_PREFIX="$(cd "$(dirname "$BLOOD_CC")/.." 2>/dev/null && pwd)"
  fi
  WGPU_PREFIX="${WGPU_PREFIX:-$HOME/.local/wgpu-native}"
fi
HOST_ARCH="$(uname -m)"
case "$HOST_ARCH" in x86_64|amd64) HOST_ARCH=x86_64 ;; aarch64|arm64) HOST_ARCH=arm64 ;; *) echo "unsupported machine $HOST_ARCH" >&2; exit 1 ;; esac
TARGET_ARCH="$HOST_ARCH"
OUT="${OUT:-$ROOT/.build/linux}"
PROFILE=--release
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --debug) PROFILE=; shift ;;
    --target) TARGET_ARCH="$2"; shift 2 ;;
    --target=*) TARGET_ARCH="${1#*=}"; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
case "$TARGET_ARCH" in aarch64|arm64) TARGET_ARCH=arm64 ;; x86_64|amd64) TARGET_ARCH=x86_64 ;; esac
TARGET_FLAG=""
if [ "$TARGET_ARCH" != "$HOST_ARCH" ]; then
  case "$TARGET_ARCH" in
    arm64)
      # Cross build: scripts/linux/setup-arm64-cross.sh prepares this prefix
      # (arm64 headers + wgpu-native aarch64 + a clang wrapper).
      CROSS_PREFIX="${CROSS_PREFIX:-$HOME/.local/arm64-toolchain}"
      WGPU_PREFIX="$CROSS_PREFIX"
      TARGET_FLAG="--target linux-arm64"
      ;;
    *) echo "build-bundle: no cross setup for $HOST_ARCH -> $TARGET_ARCH" >&2; exit 1 ;;
  esac
fi
NAME="bloodyagent-linux-$TARGET_ARCH"

if [ "$TARGET_ARCH" != "$HOST_ARCH" ] || [ -z "${BLOOD_CC:-}" ]; then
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
(cd ui && blood build $PROFILE $TARGET_FLAG -o "$STAGE/libexec/bloodyagent")

echo "[bundle] headless CLI (bloodyagent.main -> libexec/bloody)"
blood build $PROFILE --opt z $TARGET_FLAG -o "$STAGE/libexec/bloody"
ln -s bloody "$STAGE/libexec/bagcore"   # the window looks for bagcore beside itself
ln -s libexec/bloody "$STAGE/bloody"

if [ -f secureform/linux/package.blood ]; then
  echo "[bundle] secure form window"
  (cd secureform/linux && blood build $PROFILE $TARGET_FLAG -o "$STAGE/libexec/secureform")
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
