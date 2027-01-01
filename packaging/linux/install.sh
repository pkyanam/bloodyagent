#!/bin/sh
# Installs the Linux bundle for the current user only (no root): a launcher
# symlink in ~/.local/bin and a menu entry + icon under $XDG_DATA_HOME.
# The bundle folder itself stays where it is; keep it in place.
set -eu
APPDIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
BIN="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
[ -d "$APPDIR/libexec" ] || { echo "install.sh: run from the unpacked bloodyagent bundle folder" >&2; exit 1; }
mkdir -p "$BIN" "$DATA/applications" "$DATA/icons/hicolor/scalable/apps"
ln -sfn "$APPDIR/bloodyagent" "$BIN/bloodyagent"
if [ ! -e "$BIN/bloody" ] || [ -L "$BIN/bloody" ]; then ln -sfn "$APPDIR/bloody" "$BIN/bloody"; fi
sed "s|^Exec=bloodyagent|Exec=$APPDIR/bloodyagent|" "$APPDIR/share/applications/bloodyagent.desktop" > "$DATA/applications/bloodyagent.desktop"
cp -f "$APPDIR/share/icons/hicolor/scalable/apps/bloodyagent.svg" "$DATA/icons/hicolor/scalable/apps/bloodyagent.svg"
if command -v update-desktop-database >/dev/null 2>&1; then update-desktop-database "$DATA/applications" >/dev/null 2>&1 || true; fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then gtk-update-icon-cache -q -t "$DATA/icons/hicolor" >/dev/null 2>&1 || true; fi
echo "Installed bloodyagent: $BIN/bloodyagent, $DATA/applications/bloodyagent.desktop"
echo "Keep $APPDIR in place; run 'bloodyagent' or pick Bloodyagent from the menu."
