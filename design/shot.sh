#!/bin/zsh
# Runs the studio with the given flags, photographs its own window, then closes it. shot.sh OUT [flags...]
cd "${0:A:h}"
out=$1; shift
D=/Applications/CuaDriver.app/Contents/MacOS/cua-driver
BLOODYAGENT_HOME=studio/sample ../.build/ui/bin/studio "$@" 2>/tmp/studio.err &
pid=$!
sleep 1.6
win=$($D list_windows "{\"pid\":$pid}" | grep -o '"window_id": *[0-9]*' | head -1 | grep -o '[0-9]*$')
timeout 20 $D get_window_state "{\"pid\":$pid,\"window_id\":$win,\"screenshot_out_file\":\"$out\",\"include_accessibility_tree\":false,\"max_image_dimension\":0}" >/tmp/studio.state 2>&1
kill $pid
cat /tmp/studio.err; echo "window $win"
