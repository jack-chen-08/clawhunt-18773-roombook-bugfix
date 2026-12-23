# AC3 独立复核报告 · 会议室预订台缺陷修复（roombook）

- 复核角色：未接触 `reference/`、`variants/` 与 `evidence/` 历史输出的独立工程师
- 复核输入：`task/需求正文.md`、`app/**`、`lib/{db,seed,booking}.ts`、`tests/*.ts`、`e2e/*.ts`、
  `vitest.config.ts`、`rubric/{roombook_rubric.md,score.py,verify_delivery.py}`、`README.md`、`runtime.md`、`PROVENANCE.md`
- 复核方法：静态逐条对账 + 本机实跑（starter 基线、自写等价实现、变体探针、种子探针），命令与输出见文末"附录"
- 日期：2026-12-23

## 结论：BLOCKED

阻断项 3 条（B1 数据/规格自相矛盾并决定 `resolved` 门；B2 实现契约未进规格，等价正确实现得 0 分；
B3 e2e 锁死规格未写明的页面默认值）。三者修法都很小（改 1 个数 + 改 2 条断言 + 补 2~3 行规格），修完可直接 CLEAR。

判据主体质量是好的：25 条单测 ID 与 `score.py:23-40` 权重一一对应、合计 100；
starter 实跑 10/25（20 分）、失败集合恰为 15 条 F*/P*；我另写的一份**实现路线不同**的解法实跑 25/25 + e2e 6/6。
下面所有证据均为 `file:line`。

---

## 阻断项

### B1 种子 `id=18` 的 `fee_cents` 违反 R4 公式，e2e 又把该矛盾值锁成 `232.50`

- 问题：`lib/seed.ts:52` 第 18 条（望岳厅 room 6，540–720 = 180 分钟）`fee_cents: 18000`。
  按 `lib/seed.ts:30`（4800 分/时）与 R4（`task/需求正文.md:50-51`，段数 = `ceil(180/30) = 6`，
  每段 = 4800/2 = 2400）应为 `14400`。全 18 条里只有这一条不自洽（我逐条复算，其余 17 条全部吻合）。
  而 `e2e/flow.spec.ts:53` 断言 2026-03-04 收入 `232.50`，该值只能由 3000+2250+**18000** 得出；
  按 R4 落库的正确值应为 196.50，取消 `id=16` 后是 166.50 而非 `202.50`（`e2e/flow.spec.ts:55`）。
  同一矛盾也写进了 `README.md:51`（"2026-03-04 收入 23250 分"）。
- 证据：`lib/seed.ts:52`（18000）、`lib/seed.ts:30`（4800）、`task/需求正文.md:50-51`（R4）、
  `e2e/flow.spec.ts:53,55`（232.50/202.50）、`README.md:51`。
- 为什么阻断：R4 与 R7（"`revenue_cents` 为 `fee_cents` 合计"，`task/需求正文.md:66`）在这里给出互斥答案。
  解题者只要"按 R4 把历史数据算对"就把 `resolved` 打成 false，且规格没有任何一句话禁止或解释这一点
  （`task/需求正文.md:89` 只说不得改种子来"绕过"判据，不覆盖"纠正不一致"）。
  已实测：把该条改成 14400 后 **单测仍 25/25**，只有 e2e E6 挂（`e2e/flow.spec.ts:53`），
  而 `lib/seed.ts` 又**不在** `evidence/tests_manifest.sha256` 清单里（清单仅 tests/、e2e/、vitest.config.ts），
  即"改种子"不会被 sha256 闸拦下，只会通过 E6 静默掉分。
- 建议改法（二选一，首选前者）：
  1. `lib/seed.ts:52` 改 `fee_cents: 14400`；`e2e/flow.spec.ts:53` 改 `'196.50'`、`:55` 改 `'166.50'`；
     `README.md:51` 改 19650；重算 `evidence/tests_manifest.sha256`（e2e 已变），并把 `lib/seed.ts` 加进清单。
  2. 或不动数据，在 R4/R7 各加一句："种子 `fee_cents` 为历史快照，收入一律以落库 `fee_cents` 汇总，禁止按 R4 重算历史行"。

### B2 25 条单测锁死了"实现契约"，但 R1–R7 只写 HTTP 行为

- 问题：`tests/helpers.ts:4-12` 直接 `import { openDb, closeDb } from '@/lib/db'` 与
  `handleCancel, handleCreate, handleHealth, handleList, handleRooms, handleStats from '@/lib/booking'`，
  `tests/helpers.ts:46`（`post = handleCreate(db(), payload)`）与 `tests/roombook_bugfix.test.ts:62,95,109,119`
  锁死 `(db, payload|query) => { status, body }` 签名与调用方式；`tests/roombook_regression.test.ts:103`、
  `tests/roombook_bugfix.test.ts:125` 还直接 `SELECT ... FROM bookings WHERE id = ?` 锁表名/列名。
  规格里关于实现的全部表述只有 `task/需求正文.md:7`"业务规则集中在 `lib/booking.ts`，API 路由只做参数透传"，
  以及 R5/R6/R7 的 HTTP 层约定；没有一句要求保留这 6 个导出、其参数顺序、返回 `{status, body}` 形状或表结构。
- 证据：`tests/helpers.ts:4-12,25-27,45-51`、`tests/roombook_bugfix.test.ts:125-128`、
  `tests/roombook_regression.test.ts:99-106`、`task/需求正文.md:7`、`rubric/roombook_rubric.md:46`。
- 为什么阻断：让一个"HTTP 行为完全正确但把逻辑搬进 route handler / 改函数名 / 让 `handleList` 直接返回
  `{items,total}`"的等价实现拿 0/25，25 条全灭——这正是判定项 4 要排除的假阴性。
  `rubric/roombook_rubric.md:46` 声称"判据锁规则不锁实现"，但它引用的 alt1/alt2 是同批人写的、
  刻意保留了同签名的实现，不能证明这一点；我把冲突判定/排序分页/统计全改成 JS 实现也能 25/25（附录 A2），
  说明**只锁了签名，不锁 SQL 写法**——这条界限没写进规格。
- 建议改法：在 `task/需求正文.md` §2 或 §6 加一条硬契约："`lib/booking.ts` 必须保留
  `handleCreate/handleList/handleCancel/handleRooms/handleStats/handleHealth` 导出与现有
  `(db, payload|query) => { status, body }` 形状；`lib/db.ts` 保留 `openDb/closeDb`；`bookings/rooms` 表与列名不变"。
  （更彻底的做法是把 25 条单测改成走 HTTP `/api/*`，但那要重做验证资产，成本高。）

### B3 e2e 锁死了规格未写明的页面默认值

- 问题：`e2e/flow.spec.ts:7` 断言 `date-input` 默认值为 `2026-03-02`，`:14` 用"默认会议室 = 1"推出 4 行
  （3 条既有 + 1 条新增），`:12` 断言 `ok` 文案精确为"已预订"，E2 还假设默认 `booker` 为陈曦
  （`e2e/flow.spec.ts:18-26` 不填预订人）。这些默认值只存在于 starter 的
  `app/page.tsx:34`（date）、`:36`（roomId=1）、`:40`（booker=陈曦）、`:92`（`setOkMsg('已预订')`）。
  R7（`task/需求正文.md:65-68`）只规定了 testid、提交后刷新、错误展示服务端 message、"已取消"行；
  默认日期/默认会议室/默认预订人三项**在 R1–R7 与 T1–T8 中均无出处**（"已预订"可由 T8 推出，
  见 `task/需求正文.md:79`）。而 T8 恰恰要求改 `app/page.tsx:92` 附近，重写页面是合理动作。
- 证据：`e2e/flow.spec.ts:7,12,14`、`app/page.tsx:34,36,40,92`、`task/需求正文.md:65-68,79`。
- 为什么阻断：e2e 6 条全进 `resolved` 门（`rubric/score.py:110`、`task/需求正文.md:84`），
  解题者把默认日期改成"今天"（或默认会议室改成第一间之外的其它间）在规格意义上没错，
  却会连带打挂 E1/E2/E3/E6 → `resolved=false`，而报告里看不出原因。
  仅靠 `task/需求正文.md:11`"保持既有行为不回归"这一句覆盖不了 UI 默认值这种可选细节。
- 建议改法：R7 末尾补一行"页面默认：日期 `2026-03-02`、会议室 1（松风厅）、预订人`陈曦`，
  默认列表查询 `room_id=当前所选&page=1&page_size=50`；成功提示文案为'已预订'，错误时清空成功提示"。
  规格化一次，5 处隐含依赖全部收敛。

---

## 重要项（不阻断，建议修）

- **I1 P1 的性能断言不在规格里**：`tests/roombook_bugfix.test.ts:163-164` 断言 p95 ≤ 40 ms、
  200 次采样取第 190 个样本，而 R1–R7 没有任何性能条款，`task/需求正文.md:30` 却写"规格（唯一判据）"。
  实测余量很大（附录 A4：p50 ≈ 0.10 ms、p95 0.12–0.18 ms、max 1.4 ms，约 200 倍余量），当前不会误杀，
  但要连续 11 个样本超 40 ms 才失败，属于"看不见的 SLA"。建议在规格里加一行
  "`GET /api/bookings` 分页查询 p95 ≤ 40 ms（本机 200 次采样）"，或把 P1 的时间断言降级为不计分的稳定性检查。
- **I2 60 秒重复提交窗口只有正例、没有负例**：R3（`task/需求正文.md:45`）规定"最近一条在 60 秒内"，
  但 `tests/roombook_bugfix.test.ts:133-146` 只测"刚建完立刻再提交"。实测把窗口去掉、
  改成"同 room+date+start+end+booker 永久去重"，仍 **25/25**（附录 A3）——判据无法区分 60 秒与无限窗口
  （也无法区分 60 秒与 60 分钟，甚至把 `status='cancelled'` 一起纳入去重也无用例打得到）。
  建议加一条负例：用 `db()` 直接插一条 `created_at` 为 5 分钟前、同 slot 同 booker 的 booked 行，断言再次提交得 201。
- **I3 覆盖空洞（规格有、测试无）**：`TITLE_INVALID`/`BOOKER_INVALID`（`task/需求正文.md:37`）、
  `ROOM_FILTER_INVALID`（:55）、列表 `date` 非法（:55）、`page` 默认 1 与 `page_size` 默认 20/上限 50（:55）、
  `DELETE` 的 404 `BOOKING_NOT_FOUND`（:61）、`page_size` 回显钳制值（:57）均无用例；
  费用用例只出现 room 1（3000 分/时），`F3-1/F3-2/P2` 全是松风厅，`R0-2` 虽在 room 5 建单却未断言 `fee_cents`
  （`tests/roombook_regression.test.ts:27-43`）。建议在 R0-2 顺手加 `expect(r.body.fee_cents).toBe(3600)`，
  并补 2~3 条 `page_size=999 → 50`、`room_id=abc → ROOM_FILTER_INVALID` 的断言。
- **I4 `lib/seed.ts` 不在 sha256 清单**：`evidence/tests_manifest.sha256` 只覆盖 tests/、e2e/、
  `vitest.config.ts`；`task/需求正文.md:89`"不得改种子"没有机械校验（目前只靠断言间接约束，
  但 `id=18` 这类无人引用的字段改了查不出，见 B1）。建议把 `lib/seed.ts`、`lib/db.ts` 一并纳入清单。
- **I5 e2e 串行依赖放大单点失败**：`e2e/flow.spec.ts:45-47`（E5 依赖 E4 取消 `id=10`）、
  `rubric/roombook_rubric.md:33`、`e2e/playwright.config.ts:9-10`（`workers:1`、`retries:0`）。
  一处坏掉就是两条红，且报错信息指向 E5 而非根因。建议 E5 之前先 `page.reload()` 后再断言，
  或在 E5 内自带前置取消（幂等化）。
- **I6 `verify_delivery.py` 两处小瑕疵**：文件头 `:2` 写"8 组跑完"，实际是 9 组（`:142-196` 打印 1/9..9/9，
  与 `rubric/roombook_rubric.md:52` 的"9 组"对不上）；`:101` 用 `"6 passed" in p.stdout` 做字符串匹配判定，
  Playwright 若输出 `6 passed` 之外的措辞（如带 skip 或重试）就会误判，建议改用 `--reporter=json` 计数。
- **I7 R5 未写明"列表不按 status 过滤"**：`F4-1/F4-2/F5-1/P1/P2` 都要求 2026-03-02 返回 9 条（含 cancelled 的 `id=2`），
  这条只能从 `task/需求正文.md:67`"已取消行显示'已取消'"间接推出。建议 R5 明写"列表包含 cancelled 行，不按 status 过滤"，
  否则"列表只显示有效预订"这种同样合理的读法会打挂 5 条。

---

## 已核无问题项（简短）

1. 权重与文档一致：`rubric/score.py:23-40` = `rubric/roombook_rubric.md:10-20` = `README.md:43`，
   R0×10×2 + F1 11 + F2 9 + F3 11 + F4 13 + F5 5 + F6 9 + F7 6 + P 16 = **100**；
   `ID_RE`（`score.py:42`）能匹配全部 25 个 title。
2. starter 基线：实跑 `score.py .` → `score 20, passed 10, failed` 恰为 15 条 F*/P*，与
   `verify_delivery.py:144-145` 的期望完全一致。
3. R0-1..R0-10 十条全部只断言 starter 既有行为，且每条都有规格出处（`task/需求正文.md:33,35,36,47,55,61,66`）。
4. 错误码/`field`/`message` 三元组逐字对账一致：R0-3/4/9/10、F2-2（`bugfix:38-42`）、F6-1（`:111-115`）、
   F7-1（`:138-142`）与 `task/需求正文.md:33-47,61-62` 完全相同，无未规定的文案。
5. 校验顺序 房间(404)→R1(422)→重复(409)→冲突(409) 与规格 `:46` 一致，且 F7-1 第三段（换 booker 得
   `BOOKING_CONFLICT`）确实在校验顺序，不是死断言。
6. 费用：F3-1 = `ceil(30/30)×1500 = 1500`、F3-2 = `ceil(75/30)×1500 = 4500`、
   P2 = 38100→39600→36600，与 R4（`:50-52`）逐条复算一致。
7. 排序：F5-1 期望 `[8,1,4,2,3,6,5,7,9]` 与 R5 排序键 `start_min, room_id, id`（`:56`）逐条复算一致；
   F4-1/F4-2 的 5+4=9、第 3 页 1 条与前两页无重复，算术自洽。
8. 种子支撑性：`lib/seed.ts:36`（id=2，11:00–12:00，cancelled）支撑 F2-1/F6-1/E3；
   `:35`（id=1，09:00–10:00，booked）支撑 F1-1/F1-2/E2；6 间房/18 条/1 条 cancelled 与
   `task/需求正文.md:18`、`README.md:50` 一致；除 B1 的 `id=18` 外无其它不自洽行（脚本复算）。
9. 测试不依赖种子以外状态：`tests/helpers.ts:17-23` 每个用例 `freshDb()` 指向独立 mkdtemp 库，
   `vitest.config.ts:10-11` 单 fork 串行，`R0-2` 的 `id > 18` 由 `AUTOINCREMENT + 显式种子 id`（`lib/db.ts:24,53-58`）保证。
10. 实现无关性：我自写的"JS 过滤冲突 + JS 排序切片 + 内存汇总"实现（不含任何 SQL `WHERE ... AND` 冲突式、
    不用 `COUNT(*)` 做分页）实跑 **25/25 + e2e 6/6**（附录 A2），说明除 B2 的签名契约外不锁 SQL 写法。
11. e2e 环境自洽：`e2e/start_server.sh:7` 每次删库重建种子，`playwright.config.ts:21`
    `reuseExistingServer:false`，串行依赖在 `rubric/roombook_rubric.md:33`、`runtime.md:38` 已声明。
12. `verify_delivery.py` 9 组自洽：`PATCH_A_FAIL`/`PATCH_B_FAIL`（`:34-35`）均已按 `sorted()` 顺序书写，
    与 `failures()`（`:87-88`）的排序结果可比；禁词扫描（`:119-135`）排除 `.work/.workverify/evidence/node_modules`
    与自身，我实扫全仓 0 命中；清单校验按两空格切分 sha256 格式正确（`:111-115`）。
13. 未核项（按复核纪律未读）：`reference/`、`variants/`（patchA/patchB/alt1/alt2 的红绿矩阵、
    `evidence/*.txt` 历史输出）——本报告不对其结论背书，也不据此改判。

---

## 附录：复核实跑记录（均在 `/tmp` 副本或只读方式执行，未改仓库源码）

- A1 starter 基线：`cd roombook && python3 rubric/score.py .` →
  `{"score":20,"max_score":100,"passed":10,"total":25,"failed":["F1-1","F1-2","F2-1","F2-2","F3-1","F3-2","F4-1","F4-2","F4-3","F5-1","F6-1","F6-2","F7-1","P1","P2"]}`
- A2 自写等价实现（/tmp 副本，JS 冲突判定 + JS 排序切片 + JS 汇总；`app/page.tsx` 提交成功后补 `await load(...)`）：
  `npx vitest run` → `Tests 25 passed (25)`；`npx playwright test --config e2e/playwright.config.ts` → `6 passed (15.3s)`。
- A3 去窗口探针：把重复提交判定从"60 秒内"改为"永久"（`if (latest)`）→ 仍 `Tests 25 passed (25)`（支撑 I2）。
- A4 性能探针：同一库 200 次 `handleList(date:2026-03-02,page:2,page_size:5)` 三次运行
  p50 0.096–0.099 ms、p95 0.123–0.184 ms、max 1.29–1.40 ms（阈值 40 ms，支撑 I1）。
- A5 种子探针：把 `lib/seed.ts:52` 的 18000 改成 14400 → `Tests 25 passed (25)`，e2e `5 passed / 1 failed`
  （E6 断言 232.50 失败，支撑 B1）。
- A6 种子逐条复算脚本（R4 公式 vs 落库 `fee_cents`）：仅 `id=18 (room 6, 540–720, 4800)` 不符；
  booked 收入按日落库合计 = 03-02:38100、03-03:25200、03-04:23250（与 `README.md:51` 一致）。
