#!/usr/bin/env bash
# e2e 服务：干净库 + next build + next start（端口 3210，健康检查 /api/health）。
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p .work
rm -f .work/e2e.db .work/e2e.db-wal .work/e2e.db-shm
export DB_PATH="$PWD/.work/e2e.db"
export NEXT_TELEMETRY_DISABLED=1

npx next build
exec npx next start -p 3210 -H 127.0.0.1
