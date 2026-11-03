---
name: docs-management
description: AGENT.md 只登记 todo SPEC + DONE.md 归档 done 的 docs/agent 架构。开发前读 AGENT.md 定位并按当天日期建全量 SPEC；开放问题逐条澄清写 supplements；preflight 通过后编码；完工过 COMPLETION-GATE/HARD-GATE 后从 AGENT.md 移入 DONE.md。taskcard 机制已废弃（2026-10-14，留档 deprecated/taskcards/）。
whenToUse: ① 查项目进度/开发线状态（只读 AGENT.md）；② 新功能开发（建 day SPEC → preflight → 编码 → 回写）；③ 开放问题澄清与 supplements 补充；④ 完工状态回写（AGENT.md 移出 → DONE.md 归档）与 validate。
---

# Docs Management — AGENT.md 活动面 + DONE.md 归档 + day SPEC 开发管理

**管理模型（2026-10-14 起；2026-11-03 补充 todo/done 分册）**：

- **`AGENT.md` = 活动工作面，只登记 todo**（未开工/在制/未过门）。用户查进度、agent 定位开发线
  只读本文件；体量必须保持可注入，**禁止**把 done/deprecated 明细堆回来。
- **`DONE.md` = 完成归档**，承接 done / deprecated SPEC 行、已关闭开发线与历史复核记录。
  默认不注入；追溯完成项、对账历史证据时再读。
- SPEC 仍按 **day（日期目录）** 管理，是唯一开发载体；DelveMind taskcard 机制已废弃
  （索引桩留档 `deprecated/taskcards/`，`inbox/` 原文仅作归档证据，不驱动状态）。

**docs/agent 架构**：`AGENT.md`(todo 活动面) + `DONE.md`(done 归档) +
`<日期>/{todo,done,deprecated}/SPEC-*.md`(开发载体) + `supplements/`(开放问题补充) +
`inbox/`(归档证据) + `deprecated/`(废弃留档)。
历史 DelveMind 工作流规范（已废弃，仅溯源）：[references/delvemind-workflow.md](references/delvemind-workflow.md)

## 文档层级

| 层 | 路径 | 角色 |
|----|------|------|
| 活动面 | `AGENT.md` | **只登记 todo**：开发线（未关闭）+ 功能规格（todo）+ 开放问题（open）+ Inbox |
| 归档 | `DONE.md` | **done/deprecated 明细**：SPEC 行 + 已关闭开发线 + 历史安排/复核 |
| L1 | `<创建日期>/{todo,done,deprecated}/SPEC-*.md` | **开发主文档**（全量实现规格，按 day 管理，永不换日期目录） |
| L2 | `supplements/<pack>/SUP-*.md` | 开放问题补充（用户确认后的项目决策） |
| L3 | `inbox/<pack>/...` + `refs/<pack>/REF-*.md` | 归档证据与历史参照（不驱动状态） |
| 废弃 | `deprecated/` | 合并去重被取代版本 + taskcards 历史索引桩 |

**分册铁律**：

- `AGENT.md` 功能规格总览**只出现 `status: todo` 行**；done / deprecated 行只允许出现在 `DONE.md`。
- `AGENT.md` 开发线总览只保留未关闭线（`todo` / `进行中/收尾未过门`）；已 `done`/`deprecated`
  的线连同其证据摘要迁 `DONE.md`。
- `AGENT.md` 可留一行 `totals` 计数（含 done 总数）与 `DONE.md` 指针，**不留 done 明细**。
- open 的开放问题留 `AGENT.md`；resolved/deferred/waived 的 SUP 明细以 supplements 正文为准，
  总览表可在归档时收紧为计数。

## A. 开发流（day SPEC）

### A1. 定位（只读 AGENT.md）

读 `AGENT.md` 三张表定位：开发线总览（看未关闭线与归属）→ 功能规格总览（**仅 todo**，找既有
SPEC 或确认需新建）。历史完成项按需读 `DONE.md`。禁止扫描 inbox/refs/deprecated 目录树；
归档细节按开发线「计划入口」列按需进入。

### A2. 建 day SPEC（开发主文档）

没有既有 SPEC 就先建：`docs/agent/<今天>/todo/SPEC-YYYYMMDD-NN-<slug>.md`
（模板：`_templates/spec.template.md`；spec_id = 创建日期 + 当天序号，全局唯一）。
内容 = 全量实现规格（背景/验收 EARS/非目标/架构/任务拆解/验证命令），
AGENT.md 功能规格总览同步加一行（**此时 status=todo**）。**没有主文档禁止开工。**

### A3. 开放问题澄清（存在开放决策时强制）

SPEC 或需求含开放决策时，**逐条**向用户确认（一次一问，禁止批量假设、禁止编造参数），
把可执行结论写入 `supplements/<pack>/SUP-YYYYMMDD-NN-<slug>.md`
（frontmatter `status: resolved|deferred|waived`，确认前 `open`），AGENT.md 开放问题总览加行。
`status: open` 的相关问题禁止开工；开发中发现新开放问题：暂停编码回到本步。

### A4. 原子任务卡 + preflight

implementation plan 拆成 SPEC 内 `## 原子任务卡` 的 TASK-NN 卡
（目标/输入/输出/涉及文件/依赖/执行步骤/完成标准/验证命令），
`npm run spec:preflight -- SPEC-xxx` 通过前**禁止编码**。

### A5. 开发与闭环（三态 + 分册回写）

按 TASK 依赖顺序逐张实现、逐张验证：

- **todo → done**：SPEC 文件移 `<日期>/done/`，`status: done`，`completed` 填日期；
  **AGENT.md 删掉该行**，**DONE.md 功能规格归档表追加一行**；开发线若同时关闭则整行迁 DONE.md。
- **→ deprecated**：SPEC 文件移 `<日期>/deprecated/`，填 `deprecated_reason`；
  同样从 AGENT.md 移出、迁入 DONE.md（归档表 status 写 deprecated）。
- **三处一致**：`frontmatter.status` = 状态目录名 = 登记表
  （todo → AGENT.md；done/deprecated → DONE.md）。

## B. 完工 HARD-GATE

C0 逐条验收反查（对照 SPEC 验收标准 + 主链路/业务调用方接线，禁止假完成）→ 回写 SPEC →
文件移 done → **AGENT.md 移出、DONE.md 归档**（功能规格行 + 开发线行 + totals）→
`npm run spec:validate`。

## C. 进度查看（用户口径）

**看进度 = 只读 AGENT.md**：未关闭开发线 + todo SPEC + open 开放问题。
**追溯完成 = 打开 DONE.md**（不作为默认注入）。各线 README/progress 台账与
AGENT.md/DONE.md 冲突时以两册登记为准，并须把核实结论回写对应册。

## 关键原则

- **AGENT.md 只登记 todo**：done/deprecated 一律 DONE.md；避免活动面注入过长
- **DONE.md 只归档**：不承载开工门禁，不出现未完成 SPEC 的假 done
- **SPEC 按 day**：创建日期定目录，永不换日期目录；看进度 = AGENT.md，查完成 = DONE.md
- **taskcard 已废弃**：不 ingest、不建索引桩；历史桩在 `deprecated/taskcards/`
- **preflight SPEC-xxx** = plan_ready + TASK-NN 完整 + 依赖无环；通过才编码
- **开放问题一次一问**，结论落 supplements，open 禁止开工

## 反模式

❌ 把 done/deprecated SPEC 明细写回 AGENT.md（或长期不迁出）
❌ 扫描 inbox/refs/deprecated 全树找任务
❌ 无 SPEC 直接编码；或 SPEC 缺 TASK-NN 就开工
❌ 一次假设多个开放问题的答案；编造用户未确认的参数
❌ 以归档台账/README 的状态为准而不回写 AGENT.md / DONE.md
❌ 测试绿就宣布完成，跳过 COMPLETION-GATE 验收反查
❌ SPEC 换日期目录（状态迁移只在同日期的 todo/done/deprecated 之间）
❌ 只改 SPEC 文件状态、忘记分册回写（AGENT.md 移出 + DONE.md 归档）
