#!/usr/bin/env bash
# Runs the game at an older commit with today's `?perf=1` frame counter, to find which
# commit made the frame rate drop on this machine's GPU and browser.
#
#   scripts/perf-bisect.sh <commit> [port]   serve <commit> (default port 5190)
#   scripts/perf-bisect.sh --remove          delete the bisect worktree
#
# The commit is checked out into its own worktree (outside this repo, in $TMPDIR), the
# counter (apps/client/src/dev/perfOverlay.ts) is copied in and loaded from its
# index.html. Nothing in this repo's working tree changes. Open the printed address in
# your own browser, keep the window the same size for every commit, don't touch the camera
# (the start view is the same at every commit), and read the counter from t 30 s to t 40 s.
# For a heavier view, scroll all the way out first (the zoom stops at the same maximum).
# Then stop the server (Ctrl+C) and run the next commit.
set -euo pipefail

REPO="$(git rev-parse --show-toplevel)"
WORKTREE="${ROE_BISECT_DIR:-${TMPDIR:-/tmp}/roe-perf-bisect}"
OVERLAY="apps/client/src/dev/perfOverlay.ts"

if [[ "${1:-}" == "--remove" ]]; then
  git -C "$REPO" worktree remove --force "$WORKTREE" && echo "Removed $WORKTREE"
  exit 0
fi
COMMIT="${1:?usage: scripts/perf-bisect.sh <commit> [port] | --remove}"
PORT="${2:-5190}"
SHORT="$(git -C "$REPO" rev-parse --short "$COMMIT")"

if [[ -d "$WORKTREE" ]]; then
  # Back to a clean checkout (the counter and the index.html line come in again below).
  git -C "$WORKTREE" checkout --quiet --force --detach "$COMMIT"
  git -C "$WORKTREE" clean --quiet --force -- "$(dirname "$OVERLAY")"
else
  git -C "$REPO" worktree add --quiet --detach "$WORKTREE" "$COMMIT"
fi

mkdir -p "$WORKTREE/$(dirname "$OVERLAY")"
cp "$REPO/$OVERLAY" "$WORKTREE/$OVERLAY"
INDEX="$WORKTREE/apps/client/index.html"
if ! grep -q "perfOverlay.ts" "$INDEX"; then
  # Before the game's own script, so the counter sees the WebGL context being made.
  sed -i.bak "s#<script type=\"module\" src=\"/src/main.tsx\"></script>#<script type=\"module\" src=\"/src/dev/perfOverlay.ts?commit=$SHORT\"></script><script type=\"module\" src=\"/src/main.tsx\"></script>#" "$INDEX"
  rm -f "$INDEX.bak"
else
  sed -i.bak "s#/src/dev/perfOverlay.ts[^\"]*\"#/src/dev/perfOverlay.ts?commit=$SHORT\"#" "$INDEX"
  rm -f "$INDEX.bak"
fi

echo "Installing packages for $SHORT (offline, from the pnpm store)…"
(cd "$WORKTREE" && npx --yes pnpm@10 install --offline --frozen-lockfile > /dev/null)

echo
echo "  $SHORT: $(git -C "$REPO" log -1 --format=%s "$COMMIT")"
echo "  Open: http://localhost:$PORT/?map=skirmish&teams=1,2,3,4&perf=1"
echo
cd "$WORKTREE/apps/client"
exec npx vite --port "$PORT" --strictPort
