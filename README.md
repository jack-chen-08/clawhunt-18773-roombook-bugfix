# roombook · 会议室预订台缺陷修复（评测题包）

一道可评测的"缺陷修复"题：Next.js 14 App Router 全栈应用 + better-sqlite3，
初始 workspace 有 8 处缺陷（工单 T1–T8：半开区间边界、已取消占位、费用取整、分页与过滤、
排序稳定、取消状态机、重复提交、前端提交后不刷新），规格 R1–R7 写死在 `task/需求正文.md`。
外部 verifier 用 25 条 vitest 单测 + 6 条 Playwright e2e 判分：starter 10/25，参考解 25/25 + 6/6。

## 仓库结构

```
task/需求正文.md         题目正文：背景、workspace、规格 R1–R7、工单 T1–T8、约束
app/                     页面与 API 路由（缺陷所在的前端联动也在 app/page.tsx）
lib/db.ts lib/seed.ts    数据库与种子（6 间会议室 / 18 条预订 / 1 条 cancelled）
lib/booking.ts           业务逻辑（缺陷版 = starter 基线）
tests/                   25 条单测：10 条回归 + 13 条缺陷修复 + 2 条边界/性能
e2e/                     6 条 Playwright e2e + 干净库启动脚本
reference/               参考解覆盖层（lib/booking.ts 与 app/page.tsx）
variants/{patchA,patchB,alt1,alt2}
                         反规避变体：2 个错实现 + 2 个等价正确实现
scripts/                 make_ref.sh / gen_variants.py / run_all_variants.sh / shots.mjs
rubric/                  roombook_rubric.md（评分表）、score.py、verify_delivery.py
evidence/                实跑输出：单测、e2e、变体、交付自检、截图、sha256 清单
```

## 复现（本机实跑命令）

```bash
npm install                                              # Node 22 / npm 10
npx vitest run                                           # starter 基线：10 passed / 15 failed
bash scripts/make_ref.sh                                 # 生成 .work/ref（叠加 reference/）
cd .work/ref && npx vitest run                           # 参考解：25 passed
npx playwright test --config e2e/playwright.config.ts    # 参考解 e2e：6 passed（约 21 s）
python3 rubric/score.py .work/ref --e2e                  # {"score":100,"resolved":true,...}
python3 rubric/verify_delivery.py                        # 9 组自检，末行 RESULT: PASS
bash scripts/run_all_variants.sh                         # 重建全部变体矩阵，落 evidence/vitest_*.txt
```

`verify_delivery.py` 会自己复制工作区、软链 `node_modules`、叠参考解与变体，
不依赖 `.work/` 的残留；`--skip-e2e` 可跳过约 21 s 的浏览器段。

## 判分口径

- 满分 100：R0×10（各 2）+ F1 11 + F2 9 + F3 11 + F4 13 + F5 5 + F6 9 + F7 6 + P 16 = 100。
- `resolved = 单测 25/25 且 e2e 6/6`；单条明细见 `rubric/roombook_rubric.md`。
- 反规避：patchA 红 11 条、patchB 红 3 条（F3-1/F3-2/P2），alt1/alt2 各 25 全绿。

## 版本与数据

- Node v22.23.5、npm 10.9.9、next 14.2.33、react 18.3.1、better-sqlite3 11.10.0、vitest 2.1.8、@playwright/test（Chromium）。
- 种子：rooms 6（rate 2400–6000 分/时）、bookings 18（2026-03-02 9 条含 1 条 cancelled、03-03 6 条、03-04 3 条）。
- 2026-03-02 booked 收入 38100 分（540 分钟）；2026-03-03 收入 25200 分；2026-03-04 收入 23250 分。

## 授权

MIT，见 `LICENSE`；全部内容为本题包原创，见 `PROVENANCE.md`。
