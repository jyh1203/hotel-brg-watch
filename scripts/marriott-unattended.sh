#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
state="${MARRIOTT_COLLECTION_DATA_DIR:?Set a private collection state directory}"
mkdir -p "$state"
exec 9>"$state/run.lock"
flock -n 9 || { echo 'Another scheduled collection is active.'; exit 75; }
endpoint=$(timeout 90s "${MARRIOTT_CDP_HELPER:?Set the dedicated Chrome helper}")
[[ "$endpoint" =~ ^http://127\.0\.0\.1:[0-9]+$ ]] || exit 1
curl -fsS --max-time 4 "$endpoint/json/version" >/dev/null
cd "$root"
export MARRIOTT_CDP_URL="$endpoint" MARRIOTT_ONLY=1 NODE_ENV=production MARRIOTT_DEBUG=1
# Store raw collector output privately; the journal receives only the exit status.
code=0
timeout --kill-after=10s 12m node src/collect.mjs >"$state/latest-run.log" 2>&1 || code=$?
printf 'Marriott collection exit=%s; inspect the private status and history.\n' "$code"
exit "$code"
