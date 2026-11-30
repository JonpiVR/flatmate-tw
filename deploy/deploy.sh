#!/bin/bash
# Pull-based deploy: fetches origin/main and rebuilds if it changed. Run every minute by cron (see README).
# - A failing build leaves the running version untouched and is retried every 30 min (max. 3 attempts per commit).
# - Nothing is built while the Jonpi stream is live.
# - Status for the admin dashboard: data/status/deploy.json
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>.deploy.lock; flock -n 9 || exit 0
mkdir -p data/status

status() { # $1=state $2=commit $3=message
  printf '{"state":"%s","commit":"%s","deployed":"%s","message":"%s","at":"%s"}\n' \
    "$1" "$2" "$(cat data/deployed-commit 2>/dev/null || echo none)" "$3" "$(date -Is)" > data/status/deploy.json || true
}

git fetch -q origin main
NEW=$(git rev-parse origin/main)
OLD=$(cat data/deployed-commit 2>/dev/null || echo none)
FORCE=${1:-}

if [ "$FORCE" != "--force" ]; then
  [ "$NEW" = "$OLD" ] && exit 0
  # failed before? retry only every 30 minutes, at most 3 times
  if read -r FSHA FCOUNT FTIME < data/failed-commit 2>/dev/null && [ "$FSHA" = "$NEW" ]; then
    [ "${FCOUNT:-0}" -ge 3 ] && exit 0
    [ $(( $(date +%s) - ${FTIME:-0} )) -lt 1800 ] && exit 0
  fi
fi

if curl -fs --max-time 3 http://127.0.0.1:8090/api/status | grep -q '"live": true'; then
  echo "$(date -Is) stream is live, deploy of $NEW postponed"
  status postponed "${NEW:0:7}" "stream is live"
  exit 0
fi

echo "$(date -Is) deploying $NEW (was $OLD)"
status building "${NEW:0:7}" ""
git reset -q --hard origin/main
export GIT_COMMIT="${NEW:0:7}"
if docker compose build web && docker compose up -d; then
  echo "$NEW" > data/deployed-commit
  rm -f data/failed-commit
  docker image prune -f >/dev/null
  echo "$(date -Is) deployed $GIT_COMMIT"
  status ok "$GIT_COMMIT" ""
else
  COUNT=1
  if read -r FSHA FCOUNT FTIME < data/failed-commit 2>/dev/null && [ "$FSHA" = "$NEW" ]; then COUNT=$(( FCOUNT + 1 )); fi
  echo "$NEW $COUNT $(date +%s)" > data/failed-commit
  echo "$(date -Is) DEPLOY FAILED for $NEW (attempt $COUNT/3) – old version keeps running" >&2
  status failed "${NEW:0:7}" "build failed (attempt $COUNT/3), see data/deploy.log on the server"
  exit 1
fi
