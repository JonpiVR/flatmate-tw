#!/bin/bash
# Pull-based deploy: fetches origin/main and rebuilds if it changed. Run every minute by cron (see deploy/README).
# A failing typecheck/build leaves the running version untouched. Nothing is built while the Jonpi stream is live.
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>.deploy.lock; flock -n 9 || exit 0

git fetch -q origin main
NEW=$(git rev-parse origin/main)
OLD=$(cat data/deployed-commit 2>/dev/null || echo none)
if [ "${1:-}" != "--force" ]; then
  [ "$NEW" = "$OLD" ] && exit 0
  [ "$NEW" = "$(cat data/failed-commit 2>/dev/null || true)" ] && exit 0   # already failed once, wait for a new commit
fi

if curl -fs --max-time 3 http://127.0.0.1:8090/api/status | grep -q '"live": true'; then
  echo "$(date -Is) stream is live, deploy of $NEW postponed"; exit 0
fi

echo "$(date -Is) deploying $NEW (was $OLD)"
git reset -q --hard origin/main
export GIT_COMMIT="${NEW:0:7}"
if docker compose build --pull web && docker compose up -d; then
  mkdir -p data; echo "$NEW" > data/deployed-commit
  docker image prune -f >/dev/null
  echo "$(date -Is) deployed $GIT_COMMIT"
else
  echo "$(date -Is) DEPLOY FAILED for $NEW – old version keeps running" >&2
  # remember the failure so we don't rebuild the same broken commit every minute
  mkdir -p data; echo "$NEW" > data/failed-commit
  exit 1
fi
