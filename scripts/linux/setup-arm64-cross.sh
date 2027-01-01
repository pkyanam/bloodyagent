#!/usr/bin/env bash
# setup-arm64-cross.sh — prepares an x86_64 Ubuntu 24.04 machine (for example
# the Boat VM from vm-provision.sh) to cross-build the ARM64 bundle:
#   make linux TARGET=arm64     (or: make linux-arm64)
#
# It adds the arm64 architecture with Ubuntu ports, installs the cross C
# compiler and the arm64 pkg/ui development packages, unpacks the aarch64
# wgpu-native v29 release into ~/.local/wgpu-native-arm64, and creates the
# clang wrapper ~/.local/arm64-toolchain/bin/wgpu-clang that build-bundle.sh
# uses (CROSS_PREFIX). Needs sudo for apt; no other root use. qemu-user-static
# is only for smoke-running the ARM64 binaries on the x86_64 host.
set -euo pipefail
WGPU_VERSION=v29.0.1.1
T="${CROSS_PREFIX:-$HOME/.local/arm64-toolchain}"
ARCHIVE="$HOME/.local/wgpu-native-arm64"

sudo dpkg --add-architecture arm64
if ! grep -q '^Architectures: amd64' /etc/apt/sources.list.d/ubuntu.sources; then
  sudo sed -i 's/^Components: main universe restricted multiverse$/Components: main universe restricted multiverse\nArchitectures: amd64/' /etc/apt/sources.list.d/ubuntu.sources
fi
if [ ! -f /etc/apt/sources.list.d/arm64-ports.sources ]; then
  sudo tee /etc/apt/sources.list.d/arm64-ports.sources >/dev/null <<'EOF'
Types: deb
URIs: http://ports.ubuntu.com/ubuntu-ports
Suites: noble noble-updates noble-security
Components: main universe
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
Architectures: arm64
EOF
fi
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
  gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user-static \
  libwayland-dev:arm64 libxkbcommon-dev:arm64 libxcb1-dev:arm64 libxcb-randr0-dev:arm64 \
  libfreetype-dev:arm64 libharfbuzz-dev:arm64 libfontconfig-dev:arm64 libdbus-1-dev:arm64 >/dev/null

if [ ! -f "$ARCHIVE/lib/libwgpu_native.so" ]; then
  tmp="$(mktemp -d)"
  curl -fsSL "https://github.com/gfx-rs/wgpu-native/releases/download/${WGPU_VERSION}/wgpu-linux-aarch64-release.zip" -o "$tmp/wgpu.zip"
  mkdir -p "$tmp/x" "$ARCHIVE"
  unzip -q "$tmp/wgpu.zip" -d "$tmp/x"
  cp -r "$tmp/x/include/." "$ARCHIVE/include/"
  cp -r "$tmp/x/lib/." "$ARCHIVE/lib/"
  rm -rf "$tmp"
fi

# The wrapper keeps the cross libc headers under $T/include so Blood's
# external-package header check accepts them (same idea as wgpu-clang for
# wgpu-native). Arch-independent desktop headers (Wayland, XCB, xkbcommon,
# FreeType, HarfBuzz, Fontconfig) come from /usr/include, which the wrapper
# lists as a system directory after $T/include.
rm -rf "$T"
mkdir -p "$T/bin" "$T/include"
cp -rL /usr/aarch64-linux-gnu/include/. "$T/include/"
cp -r "$ARCHIVE/include/webgpu" "$T/include/"
ln -s "$ARCHIVE/lib" "$T/lib"
cat > "$T/bin/wgpu-clang" <<WRAP
#!/bin/sh
prefix="$T"
res="\$(clang-20 -print-resource-dir)/include"
exec clang-20 --target=aarch64-linux-gnu --gcc-toolchain=/usr -nostdinc -isystem "\$res" -isystem "\$prefix/include" -isystem /usr/include -DUI_LINUX_HAS_WGPU=1 -I"\$prefix/include" -L"\$prefix/lib" -L/usr/lib/aarch64-linux-gnu "-Wl,-rpath,\\\$ORIGIN/../lib" -Wl,-rpath,"\$prefix/lib" "\$@"
WRAP
chmod +x "$T/bin/wgpu-clang"
echo "[arm64] toolchain at $T; build with: make linux TARGET=arm64"
