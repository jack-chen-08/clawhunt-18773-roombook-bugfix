#!/usr/bin/env python3
"""交付自检闸：9 组跑完后打印 RESULT: PASS / RESULT: FAIL。

检查项
  1. starter 基线：R0-1..10 全绿、F*/P* 15 条全红
  2. reference：25 条全绿
  3. patchA（只修冲突边界与已取消占位）：恰好红 11 条
  4. patchB（按整小时四舍五入计费）：恰好红 F3-1 / F3-2 / P2
  5. alt1（JS 过滤+JS 排序切片）：25 条全绿
  6. alt2（COUNT 探冲突+位运算计费+条件更新）：25 条全绿
  7. e2e：6 条全绿
  8. tests/、e2e/、vitest.config.ts、lib/seed.ts、lib/db.ts 未被改动（manifest 校验）
  9. 正文禁词扫描（待审标书 / batch / 2137 / 2201）

用法: python3 rubric/verify_delivery.py [--skip-e2e]
退出码 0 = PASS
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / ".workverify"
ID_RE = re.compile(r"^(R0-\d+|F\d-\d+|P\d+)\b")
APP_ITEMS = ["app", "lib", "tests", "e2e", "package.json", "next.config.mjs", "tsconfig.json", "vitest.config.ts"]
PATCH_A_FAIL = ["F3-1", "F3-2", "F4-1", "F4-2", "F4-3", "F5-1", "F6-1", "F6-2", "F7-1", "P1", "P2"]
PATCH_B_FAIL = ["F3-1", "F3-2", "P2"]
BANNED = ["待审标书", "batch", "2137", "2201"]


def make_workdir(target: Path, with_reference: bool, variant: str | None = None) -> Path:
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    for item in APP_ITEMS:
        src = ROOT / item
        dst = target / item
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            shutil.copy2(src, dst)
    os.symlink(ROOT / "node_modules", target / "node_modules")
    if with_reference:
        for src in (ROOT / "reference").rglob("*"):
            if src.is_file():
                dst = target / src.relative_to(ROOT / "reference")
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
    if variant:
        for src in (ROOT / "variants" / variant).rglob("*"):
            if src.is_file():
                dst = target / src.relative_to(ROOT / "variants" / variant)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
    return target


def run_unit(app_dir: Path) -> dict[str, bool]:
    out = Path(tempfile.mkdtemp()) / "vitest.json"
    subprocess.run(
        ["npx", "vitest", "run", "--reporter=json", "--outputFile", str(out)],
        cwd=app_dir,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if not out.exists():
        return {}
    data = json.loads(out.read_text())
    res: dict[str, bool] = {}
    for fr in data.get("testResults", []):
        for a in fr.get("assertionResults", []):
            m = ID_RE.match(a.get("title", ""))
            if m:
                res[m.group(1)] = a.get("status") == "passed"
    return res


def failures(res: dict[str, bool]) -> list[str]:
    return sorted(k for k, v in res.items() if not v)


def run_e2e(ref_dir: Path) -> tuple[bool, str]:
    report = ref_dir / ".work" / "e2e_report.json"
    report.parent.mkdir(parents=True, exist_ok=True)
    if report.exists():
        report.unlink()
    env = dict(os.environ, PLAYWRIGHT_JSON_OUTPUT_NAME=str(report))
    p = subprocess.run(
        ["npx", "playwright", "test", "--config", "e2e/playwright.config.ts", "--reporter=json"],
        cwd=ref_dir,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        check=False,
    )
    stats: dict = {}
    if report.exists():
        stats = json.loads(report.read_text(encoding="utf-8")).get("stats", {})
    ok = p.returncode == 0 and stats.get("expected") == 6 and stats.get("unexpected", 0) == 0
    tail = (
        f"expected={stats.get('expected')} unexpected={stats.get('unexpected')} "
        f"skipped={stats.get('skipped')} flaky={stats.get('flaky')}"
    )
    if not ok:
        tail += "\n" + "\n".join(p.stdout.strip().splitlines()[-3:])
    return ok, tail


def check_manifest() -> tuple[bool, str]:
    manifest = ROOT / "evidence" / "tests_manifest.sha256"
    if not manifest.exists():
        return False, "缺 evidence/tests_manifest.sha256"
    bad = []
    for line in manifest.read_text().splitlines():
        if not line.strip():
            continue
        digest, rel = line.split("  ", 1)
        f = ROOT / rel
        if not f.exists() or hashlib.sha256(f.read_bytes()).hexdigest() != digest:
            bad.append(rel)
    return (not bad), ("tests/e2e 校验通过" if not bad else f"被改动: {bad}")


def check_banned() -> tuple[bool, str]:
    hits = []
    for f in sorted(ROOT.rglob("*")):
        if not f.is_file():
            continue
        rel = f.relative_to(ROOT)
        if rel.parts[0] in {"node_modules", ".work", ".workverify", ".next", ".git", "evidence"}:
            continue
        if rel.as_posix() == "rubric/verify_delivery.py":
            continue
        if f.suffix not in {".md", ".ts", ".tsx", ".json", ".mjs", ".py", ".sh", ".css"}:
            continue
        text = f.read_text(errors="ignore")
        for word in BANNED:
            if word in text:
                hits.append(f"{rel}:{word}")
    return (not hits), ("正文禁词 0 命中" if not hits else f"命中: {hits[:6]}")


def main() -> int:
    skip_e2e = "--skip-e2e" in sys.argv
    ok = True

    print("== 1/9 starter 基线 ==")
    r0 = run_unit(make_workdir(WORK / "starter", False))
    want_fail = sorted(k for k in r0 if not k.startswith("R0-"))
    cond = len(r0) == 25 and failures(r0) == want_fail and len(want_fail) == 15
    print(f"  passed={sum(r0.values())}/25 failed={len(failures(r0))} -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 2/9 reference ==")
    ref_dir = make_workdir(WORK / "reference", True)
    r1 = run_unit(ref_dir)
    cond = len(r1) == 25 and all(r1.values())
    print(f"  passed={sum(r1.values())}/25 -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 3/9 patchA（只修冲突边界+已取消占位，应红 11 条）==")
    r2 = run_unit(make_workdir(WORK / "patchA", True, "patchA"))
    cond = failures(r2) == PATCH_A_FAIL
    print(f"  failed={failures(r2)} -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 4/9 patchB（按整小时四舍五入计费，应红 F3-1/F3-2/P2）==")
    r3 = run_unit(make_workdir(WORK / "patchB", True, "patchB"))
    cond = failures(r3) == PATCH_B_FAIL
    print(f"  failed={failures(r3)} -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 5/9 alt1（JS 过滤+JS 排序切片，应全绿）==")
    r4 = run_unit(make_workdir(WORK / "alt1", True, "alt1"))
    cond = len(r4) == 25 and all(r4.values())
    print(f"  passed={sum(r4.values())}/25 -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 6/9 alt2（COUNT 探冲突+位运算计费+条件更新，应全绿）==")
    r5 = run_unit(make_workdir(WORK / "alt2", True, "alt2"))
    cond = len(r5) == 25 and all(r5.values())
    print(f"  passed={sum(r5.values())}/25 -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 7/9 e2e ==")
    if skip_e2e:
        print("  skipped")
    else:
        cond, tail = run_e2e(ref_dir)
        print(f"  {tail.splitlines()[-1] if tail else 'no output'} -> {'OK' if cond else 'BAD'}")
        ok &= cond

    print("== 8/9 tests/e2e 清单校验 ==")
    cond, msg = check_manifest()
    print(f"  {msg} -> {'OK' if cond else 'BAD'}")
    ok &= cond

    print("== 9/9 正文禁词扫描 ==")
    cond, msg = check_banned()
    print(f"  {msg} -> {'OK' if cond else 'BAD'}")
    ok &= cond

    shutil.rmtree(WORK, ignore_errors=True)
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
