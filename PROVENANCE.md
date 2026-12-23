# PROVENANCE

本题目包全部内容（题目正文、初始 workspace、参考解、验证用例、评分表、反规避变体、证据）
均为 2026-12-23 为 ClawHunt 任务 #18773 原创编写，未复制任何第三方仓库的代码、文档或测试。

- 业务背景（会议室预订、半小时计费、半开区间判冲突）来自题目要求本身，属于通用业务规则。
- 依赖均为公开 npm 包（next、react、better-sqlite3、vitest、@playwright/test），通过 `package.json`
  正常声明，未内嵌、未改写其源码。
- 参考解（`reference/`）与变体（`variants/`）由 `scripts/gen_variants.py` 从 starter/reference
  文本派生，可在本机重跑复现。
- 证据目录中的输出为本机实跑结果的原始落盘，未手工改写数值。

授权：MIT（见 `LICENSE`）。
