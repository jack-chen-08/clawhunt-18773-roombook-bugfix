#!/usr/bin/env bash
# 生成参考解工作区：app/ lib/ tests/ e2e/ 拷贝 + reference/ 覆盖 + node_modules 软链。
# 用法: scripts/make_ref.sh [目标目录]   默认 .work/ref
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/.work/ref}"

rm -rf "$OUT"
mkdir -p "$OUT"
cd "$ROOT"
cp -r app lib tests e2e package.json next.config.mjs tsconfig.json vitest.config.ts "$OUT"/
ln -s "$ROOT/node_modules" "$OUT/node_modules"
cp -r reference/. "$OUT"/
echo "reference overlay ready: $OUT"
