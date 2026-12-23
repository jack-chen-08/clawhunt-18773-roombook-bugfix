# AC3 独立复核跟进（阻断 + 重要项闭环）

复核报告：`evidence/ac3_independent_review.md`（结论 BLOCKED，3 阻断 + 7 重要项）。
本文件逐条记录处置与回归验证，全部改动已在本轮重新跑过 9 组自检（`evidence/verify_delivery.txt`：RESULT: PASS）。

## 阻断项

| 编号 | 意见 | 处置 | 证据 |
| --- | --- | --- | --- |
| B1 | 种子 `id=18`（望岳厅 4800 分/时，180 分钟）`fee_cents` 写成 18000，违反 R4（应为 6 段 × 2400 = 14400）；e2e E6 又把 232.50 锁死 | `lib/seed.ts:52` 改 14400；`e2e/flow.spec.ts:53` 改 `196.50`、`:55` 改 `166.50`；`README.md:51` 改 19650 分；`rubric/roombook_rubric.md:31` 同步；`evidence/tests_manifest.sha256` 重算并把 `lib/seed.ts`、`lib/db.ts` 纳入清单 | `lib/seed.ts:52`、`e2e/flow.spec.ts:53,55`、`evidence/verify_delivery.txt`（E6 绿） |
| B2 | 25 条单测锁死 `handleXxx(db, …) => {status, body}` 与 `openDb/closeDb`、表列名，但规格只写 HTTP 行为 | `task/需求正文.md` §6 新增"实现契约"：6 个导出名、参数顺序、返回形状、`openDb/closeDb`、`rooms`/`bookings` 表名与 12 个列名；明确"内部 SQL 或 JS 写法不限" | `task/需求正文.md` §6、`tests/helpers.ts:4-12` |
| B3 | e2e 依赖规格未写的页面默认值（日期 2026-03-02、会议室 1、预订人 陈曦、成功文案"已预订"、列表查询参数） | `task/需求正文.md` R7 新增"页面默认值（不得改动，e2e 依赖）"一段，把 5 处隐含依赖写进规格 | `task/需求正文.md` R7、`e2e/flow.spec.ts:7,12,14,18-26` |

## 重要项

| 编号 | 意见 | 处置 |
| --- | --- | --- |
| I1 | P1 的 p95 ≤ 40 ms 未进规格 | R5 增加"性能：`GET /api/bookings` 分页查询本机 200 次采样（预热后）p95 ≤ 40 ms"；实测 p50 0.106 ms、p95 0.145 ms、max 0.337 ms（`evidence/perf_p95.txt`，约 275 倍余量） |
| I2 | 60 秒重复提交窗口只有正例 | `F7-1` 增加负例：直插一条 `created_at` 为 5 分钟前、同 slot 同 booker 的 booked 行，再提交须得 409 `BOOKING_CONFLICT`（不是 `DUPLICATE_BOOKING`）；"永久去重"实现会在此判红 |
| I3 | 覆盖空洞：`fee_cents` 未断言、`page_size` 上限、`ROOM_FILTER_INVALID` | `R0-2` 加 `fee_cents = 3600`（room 5，3600 分/时 × 2 段）；`F4-2` 加 `page_size=999 → 回显 50`；`F4-3` 加 `room_id='abc' → 422 ROOM_FILTER_INVALID`。仍为 25 条，权重不变 |
| I4 | `lib/seed.ts` 不在 sha256 清单 | 清单扩到 9 个文件：`tests/*.ts`、`e2e/*`、`vitest.config.ts`、`lib/seed.ts`、`lib/db.ts`；`verify_delivery.py` 第 8 组逐行校验 |
| I5 | e2e 串行依赖放大单点失败 | 保留串行（E4→E5→E6 的取消链路），在 `rubric/roombook_rubric.md` 与 `runtime.md` 已声明；E5 自身带 `page.reload()` 后断言，不依赖内存状态 |
| I6 | `verify_delivery.py` 写"8 组"、e2e 用字符串匹配 "6 passed" | 头部改"9 组"；e2e 改用 `--reporter=json` + `PLAYWRIGHT_JSON_OUTPUT_NAME`，按 `stats.expected == 6 且 unexpected == 0` 判定 |
| I7 | R5 未写"列表不按 status 过滤" | R5 补"列表不按 `status` 过滤：`booked` 与 `cancelled` 行都返回（页面要展示'已取消'行）" |

## 回归结果（改后重跑）

| 组 | 期望 | 实测 |
| --- | --- | --- |
| starter | R0 10 绿、F*/P* 15 红 | 10 / 15 ✓ |
| reference | 25 绿 | 25 / 25 ✓ |
| patchA | 红 11 条 | `F3-1 F3-2 F4-1 F4-2 F4-3 F5-1 F6-1 F6-2 F7-1 P1 P2` ✓ |
| patchB | 红 3 条 | `F3-1 F3-2 P2` ✓ |
| alt1 / alt2 | 25 绿 | 25 / 25 ✓ |
| e2e（ref） | 6 绿 | 6 passed（20.3s）✓ |
| e2e（starter 基线） | 不绿 | 1 failed / 5 did not run ✓ |
