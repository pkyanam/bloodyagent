#!/bin/zsh
# The studio's own drawn frame, without the desktop's glass. pic.sh OUT [flags...]
cd "${0:A:h}"; out=$1; shift
BLOODYAGENT_HOME=studio/sample ../.build/ui/bin/studio "$@" --picture "$out"
