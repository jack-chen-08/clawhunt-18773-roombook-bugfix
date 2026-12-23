# 运行环境与本机实测

## 环境

| 项 | 版本 / 值 |
| --- | --- |
| OS | WSL2，Ubuntu，x86_64，8 核 / 15 GiB |
| Node / npm | v22.23.5 / 10.9.9 |
| next / react / react-dom | 14.2.33 / 18.3.1 / 18.3.1 |
| better-sqlite3 | 11.10.0（本地编译成功，无联网运行时依赖） |
| vitest | 2.1.8 |
| @playwright/test | Chromium（`~/.cache/ms-playwright` 已装） |
| 数据库 | 默认 `data/roombook.db`，测试/CI 用 `DB_PATH` 指向临时文件，每次重建种子 |

`npm install` 在干净目录约 200 个包、几十秒量级；无私有源、无 postinstall 联网。

## 命令与实测（2026-12-23，本机）

```text
npm install                                    # 成功
npx vitest run                                 # starter: 10 passed / 15 failed（约 0.4 s）
npx vitest run                                 # reference: 25 passed（约 0.4 s）
npx next build && npx next start -p 3210       # 构建成功；/api/health -> {"ok":true}
npx playwright test --config e2e/playwright.config.ts
                                               # reference: 6 passed（20.3–21.4 s，含 next build）
python3 rubric/score.py .work/ref --e2e        # score 100 / max 100 / resolved true
python3 rubric/verify_delivery.py              # 9 组全 OK，RESULT: PASS
bash scripts/run_all_variants.sh               # starter 10/15、ref 25/0、patchA 14/11、patchB 22/3、alt1 25/0、alt2 25/0
```

性能判据 P1：`page=2&page_size=5` 连续 200 次（预热 20 次），单次耗时取自
`process.hrtime.bigint()`，断言 p95 ≤ 40 ms；实测见 `evidence/perf_p95.txt`。

## e2e 说明

- `e2e/start_server.sh` 每次运行时删除并重建 `DB_PATH` 指向的库，然后 `next build` + `next start -H 127.0.0.1 -p 3210`，
  由 Playwright 的 `webServer` 等待 `/api/health` 就绪。
- 用例串行且按顺序依赖（E1 建 10:00–11:00，E4/E5 取消 id=10，E6 取消 id=16），所以 `workers: 1`、`retries: 0`。
- 本机无 Docker 参与；Next 的 Dev 模式未使用（避免 HMR 抖动干扰断言）。

## 已知边界

- `better-sqlite3` 是原生模块，换 Node 大版本需要重新 `npm rebuild better-sqlite3`。
- 费用以整数分计算，`hourly_rate_cents` 均为偶数（2400–6000），种子与用例均按此构造。
- 本包未包含解题者的做题过程记录，只包含题目、验证与评分资产。
