#!/usr/bin/env bash
# Weekly curated-channel recency: YouTube → ScienceVideoDB Postgres.
#
# NOT INSTALLED. Sketch only. Do not add this to Jetson crontab until Gary
# asks. GLMP/ATAP search sweeps stay manual.
#
# Proposed crontab (America/New_York), Sunday before the existing 21:30 copy:
#   0 20 * * 0 bash /media/sdcard/scheduler/scout/weekly-channel-recency.sh
#
# What this does
#   Incremental ingest for the 14 original catalog channels in
#   packages/ingestion/config/curated-channels.json (publishedAfter last_checked).
#   Cheap playlistItems calls. Does not run sweep-glmp-videos.ts.
#   Does not write Firestore — tonight's sync_recent_videos.sh (21:30, 14-day
#   window) copies any new publishes.
#
# What this must not do
#   npm run ingest:all — last_checked IS NULL on sweep one-offs would firehose.
#
# Run by hand from this repo (Yoga / wherever Node + Cloud SQL proxy live):
#   USE_SECRETS_MANAGER=true npm run ingest:curated:list --workspace=packages/ingestion
#   USE_SECRETS_MANAGER=true npm run ingest:curated --workspace=packages/ingestion
#
# First catch-up after months idle: --limit 15 (default here) is enough.
# Jetson still needs a sciencevideodb checkout + Node 18 + npm ci before cron.

set -euo pipefail

ROOT="${SCIENCEVIDDB_ROOT:-/media/sdcard/sciencevideodb}"
INGEST_DIR="$ROOT/packages/ingestion"
LOG="${CHANNEL_RECENCY_LOG:-/media/sdcard/logs/channel_recency_cron.log}"
ENV_FILE="${COPERNICUS_ENV:-/home/gary/.config/copernicus/env}"
CREDS="${GOOGLE_APPLICATION_CREDENTIALS:-/home/gary/.config/copernicus/gcp-sa.json}"
PROXY="${CLOUD_SQL_PROXY:-/media/sdcard/bin/cloud-sql-proxy}"
INSTANCE="${SCIENCEVIDDB_INSTANCE:-regal-scholar-453620-r7:us-central1:scienceviddb-db}"
PROXY_PORT="${SCIENCEVIDDB_PROXY_PORT:-5433}"
LIMIT="${CHANNEL_RECENCY_LIMIT:-15}"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  . "$ENV_FILE"
fi
export GOOGLE_APPLICATION_CREDENTIALS="$CREDS"
export GOOGLE_CLOUD_PROJECT="${GOOGLE_CLOUD_PROJECT:-regal-scholar-453620-r7}"
export USE_SECRETS_MANAGER="${USE_SECRETS_MANAGER:-true}"

mkdir -p "$(dirname "$LOG")"
echo "$(date -Iseconds) weekly_channel_recency limit=${LIMIT} root=${ROOT}" >> "$LOG"

if [[ ! -d "$INGEST_DIR" ]]; then
  echo "$(date -Iseconds) missing ingest tree at $INGEST_DIR — not installed" >> "$LOG"
  exit 2
fi

started_proxy=0
proxy_pid=""
if ! (ss -lnt 2>/dev/null || netstat -lnt 2>/dev/null) | grep -q ":${PROXY_PORT} "; then
  if [[ ! -x "$PROXY" ]]; then
    echo "$(date -Iseconds) missing cloud-sql-proxy at $PROXY" >> "$LOG"
    exit 2
  fi
  "$PROXY" --address 127.0.0.1 --port "$PROXY_PORT" "$INSTANCE" >> "$LOG" 2>&1 &
  proxy_pid=$!
  started_proxy=1
  ready=0
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if (ss -lnt 2>/dev/null || netstat -lnt 2>/dev/null) | grep -q ":${PROXY_PORT} "; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" -ne 1 ]]; then
    echo "$(date -Iseconds) cloud-sql-proxy did not listen on ${PROXY_PORT}" >> "$LOG"
    kill "$proxy_pid" 2>/dev/null || true
    exit 2
  fi
fi

set +e
(
  cd "$INGEST_DIR"
  npx tsx src/index.ts --curated --limit "$LIMIT"
) >> "$LOG" 2>&1
rc=$?
set -e

if [[ "$started_proxy" -eq 1 && -n "$proxy_pid" ]]; then
  kill "$proxy_pid" 2>/dev/null || true
  wait "$proxy_pid" 2>/dev/null || true
fi

echo "$(date -Iseconds) exit=${rc}" >> "$LOG"
exit "$rc"
