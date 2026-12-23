#!/usr/bin/env bash
# 跑 4 个变体 + starter 基线 + reference，把每组 vitest 结果落到 evidence/。
# 用法: scripts/run_all_variants.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

run_group() {
  local tag="$1" dir="$2" overlay="$3"
  rm -rf "$dir"
  mkdir -p "$dir"
  cp -r app lib tests e2e package.json next.config.mjs tsconfig.json vitest.config.ts "$dir"/
  ln -s "$ROOT/node_modules" "$dir/node_modules"
  if [ -n "$overlay" ]; then cp -r "$overlay/." "$dir"/; fi
  ( cd "$dir" && npx vitest run --reporter=verbose > "$ROOT/evidence/vitest_${tag}.txt" 2>&1 || true )
  local passed failed
  passed=$(grep -Eo "[0-9]+ passed" "$ROOT/evidence/vitest_${tag}.txt" | tail -1 | cut -d' ' -f1 || echo 0)
  failed=$(grep -Eo "[0-9]+ failed" "$ROOT/evidence/vitest_${tag}.txt" | tail -1 | cut -d' ' -f1 || echo 0)
  echo "$tag: passed=${passed:-0} failed=${failed:-0}"
}

run_group starter "$ROOT/.work/starter" ""
run_group ref "$ROOT/.work/ref" "$ROOT/reference"
for v in patchA patchB alt1 alt2; do
  run_group "$v" "$ROOT/.work/$v" "$ROOT/variants/$v"
done
