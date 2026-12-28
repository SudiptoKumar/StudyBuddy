#!/usr/bin/env bash
# Future-proof upstream sync: re-copy OpenMAIC + DeepTutor, verify 99%+, never touch apps/studybuddy
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OPENMAIC_SRC="${OPENMAIC_SRC:-$HOME/workspace/studybuddy-base/openmaic}"
DEEPTUTOR_SRC="${DEEPTUTOR_SRC:-$HOME/workspace/studybuddy-base/deeptutor}"
echo "OpenMAIC: $(git -C "$OPENMAIC_SRC" rev-parse HEAD)"
echo "DeepTutor: $(git -C "$DEEPTUTOR_SRC" rev-parse HEAD)"
rsync -a --delete --exclude .git --exclude node_modules --exclude .next "$OPENMAIC_SRC/" "$ROOT/apps/openmaic/"
rsync -a --delete --exclude .git --exclude node_modules --exclude .next --exclude __pycache__ "$DEEPTUTOR_SRC/" "$ROOT/services/deeptutor/"
node "$ROOT/scripts/verify-copy.mjs"
echo "Upstream sync done. Review git diff, run build, screenshots, then PR. Rollback: git revert the sync commit."
