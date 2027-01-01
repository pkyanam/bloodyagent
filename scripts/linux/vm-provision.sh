#!/usr/bin/env bash
# Provision a fresh Ubuntu 24.04 x86_64 Boat sandbox for building and testing bloodyagent's Linux app.
# Idempotent; no secrets are read or written. Usage: bash vm-provision.sh [repo-url] [branch]
set -euo pipefail
REPO="${1:-https://github.com/pkyanam/bloodyagent.git}"
BRANCH="${2:-linux}"
BLOOD_VERSION=0.0.30
WGPU_VERSION=v29.0.1.1
ARCH="$(uname -m)"
export DEBIAN_FRONTEND=noninteractive

sudo apt-get update -qq
sudo apt-get install -y -qq --no-install-recommends \
  clang-20 lld-20 libxcb-randr0-dev libsecret-tools libglib2.0-bin libdbus-1-dev libssl-dev \
  libwayland-dev libxkbcommon-dev libxcb1-dev libfreetype-dev libharfbuzz-dev libfontconfig-dev pkg-config \
  mesa-vulkan-drivers libvulkan1 vulkan-tools mesa-utils \
  sway weston xwayland grim wl-clipboard wtype xclip xdotool wmctrl scrot imagemagick x11-utils x11-xserver-utils \
  dbus-x11 gnome-keyring libnotify-bin xdg-utils zenity jq curl ca-certificates git make \
  fonts-dejavu-core fonts-liberation fonts-noto-core >/tmp/apt-install.log 2>&1
sudo ln -sf /usr/bin/clang-20 /usr/local/bin/clang-20
echo "[provision] apt done"

# Blood 0.0.30 toolchain (pinned by package.blood)
BLOOD_DIR="$HOME/.local/blood-$BLOOD_VERSION"
if [ ! -x "$BLOOD_DIR/blood" ]; then
  case "$ARCH" in x86_64) barch=x86_64 ;; aarch64|arm64) barch=arm64 ;; *) echo "unsupported arch $ARCH"; exit 1 ;; esac
  tmp="$(mktemp -d)"
  curl -fsSL "https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}/blood-${BLOOD_VERSION}-linux-${barch}.tar.gz" -o "$tmp/blood.tar.gz"
  want="$(curl -fsSL "https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}/SHA256SUMS.txt" | awk -v n="blood-${BLOOD_VERSION}-linux-${barch}.tar.gz" '$2==n {print $1}')"
  echo "$want  $tmp/blood.tar.gz" | sha256sum -c -
  mkdir -p "$BLOOD_DIR"
  tar -xzf "$tmp/blood.tar.gz" -C "$BLOOD_DIR"
  rm -rf "$tmp"
fi
mkdir -p "$HOME/.local/bin"
ln -sf "$BLOOD_DIR/blood" "$HOME/.local/bin/blood"
echo "[provision] blood $($HOME/.local/bin/blood --version)"

# wgpu-native v29 outside system search paths, with the Clang wrapper pkg/ui's README requires.
WGPU="$HOME/.local/wgpu-native"
if [ ! -f "$WGPU/lib/libwgpu_native.so" ]; then
  case "$ARCH" in x86_64) warch=x86_64 ;; aarch64|arm64) warch=aarch64 ;; *) exit 1 ;; esac
  tmp="$(mktemp -d)"
  curl -fsSL "https://github.com/gfx-rs/wgpu-native/releases/download/${WGPU_VERSION}/wgpu-linux-${warch}-release.zip" -o "$tmp/wgpu.zip"
  mkdir -p "$tmp/x" "$WGPU"
  unzip -q "$tmp/wgpu.zip" -d "$tmp/x"
  mkdir -p "$WGPU/include" "$WGPU/lib"
  cp -r "$tmp/x/include/." "$WGPU/include/"
  cp -r "$tmp/x/lib/." "$WGPU/lib/"
  for f in LICENSE* COPYING* README*; do [ -f "$tmp/x/$f" ] && cp "$tmp/x/$f" "$WGPU/" ; done || true
  rm -rf "$tmp"
fi
mkdir -p "$WGPU/bin"
cat > "$WGPU/bin/wgpu-clang" <<WRAP
#!/bin/sh
prefix="$WGPU"
exec clang-20 -DUI_LINUX_HAS_WGPU=1 -I"\$prefix/include" -L"\$prefix/lib" -Wl,-rpath,"\$prefix/lib" '-Wl,-rpath,\$ORIGIN/../lib' "\$@"
WRAP
chmod +x "$WGPU/bin/wgpu-clang"
ls "$WGPU/include" "$WGPU/lib" | head

# Checkout (CLONE=0 skips it: scripts/linux/ci.sh copies the local working tree instead)
if [ "${CLONE:-1}" = 1 ] && [ ! -d "$HOME/bloodyagent/.git" ]; then
  git clone -q -b "$BRANCH" "$REPO" "$HOME/bloodyagent"
fi
if [ -d "$HOME/bloodyagent/.git" ]; then
  echo "[provision] repo $(git -C "$HOME/bloodyagent" log --oneline -1)"
fi
echo "[provision] OK"
