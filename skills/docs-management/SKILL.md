---
name: docs-management
description: 软件工厂（s38-mono / ncode fork）研发任务台账与 SPEC 生命周期规范。管理 docs/agent：AGENT.md 只登记 todo，DONE.md 归档 done/deprecated，SPEC 按创建日期目录三态，开放问题写 supplements。按 SDLC 主链把 CodeGraph 调研、影响分析、DoD、COMPLETION-GATE 证据、意图复核、交付核验写进 SPEC。触发：查进度或开发线状态；开新功能、写 SPEC、拆任务卡、preflight；开发中回写进度、勾 AC；完工、回收归档、废弃、合并接管、重开、撞号改号、暂停；开放问题澄清与 SUP 裁决；validate 报错、登记与实际不符、用户说「状态不对 / 对账 / 归档 / 关单 / 体检」。
metadata:
  short-description: docs/agent 研发台账、SPEC 生命周期与完工门
---

# Docs Management — 软件工厂研发台账与 SPEC 生命周期

本 skill 管本仓库**研发任务**的状态：做什么（SPEC）、做到哪（登记册）、凭什么算完（完工门证据）。
上位规范：`AGENTS.md`（宪法）> `docs/ai-development-standard.md`（工程细则）> 本 skill。
冲突时以上位为准，并回写本 skill。

## 0. 边界

| 表面 | 管什么 | 归谁 |
|------|--------|------|
| `docs/agent/`（本 skill） | 研发 SPEC 三态、登记册、开放问题、完工证据 | 本 skill |
| `docs/design/{done,todo}` | 架构 / 设计决策、ADR | 设计评审；SPEC 只放链接 |
| `AGENTS.md`、`docs/ai-development-standard.md` | 长期实施规则 | 开发中沉淀出的新规则回写这里 |
| AgentDB | 跨会话派生经验、召回 | 自动抽取；不往 `memories/` 文件轨写 |
| 产品项目 `.specify/`（⑩ 文档状态机） | 用户产品的层态 | ncode 本体；查看用 `ncode docs status`，**不归本 skill** |
| 产品版本台账（VER-xxx） | 产品版本 | `ncode docs … --family ver`，不归本 skill |

台账的真相是三处同时成立：**SPEC frontmatter.status = SPEC 所在状态目录 = 登记册**
（todo → AGENT.md；done / deprecated → DONE.md）。任何状态改动都是成套改动，做一半就是漂移。

## 1. 工具

| 命令 | 用途 |
|------|------|
| `ncode docs validate` | 只读对账两册、SPEC、SUP、开发线（= `npm run spec:validate`） |
| `ncode docs preflight SPEC-xxx` | 只读检查能否开工：登记、`plan_ready`、任务卡、设计节、open SUP |
| `codegraph status / explore / context / node / impact / affected / callers` | as-is 调研、影响分析、接线核验（细则 §4）。`sync` / `index` 必须串行 |
| `just fmt` / `just test -p <crate>` / `just test` | 自验（在 `ncode-rs/` 下运行） |
| `git mv` | SPEC 状态迁移时移动文件 |

- validate 只读，不会帮你改文件。末行「0 个错误」才算过；`[历史提示]` 是旧的重复编号，不修。
- validate **不查**：`updated` 日期、登记标题是否漂移、AC 勾选和状态是否匹配、旧链接、证据是否还在。
  这些由迁移清单和体检兜住。
- 台账和 SPEC 一律逐文件手工编辑，**不写脚本批量改**（仓库规范 §5.2）。

## 2. 开发主链 × 台账触点

细则 §3 规定的 9 步主链里，每一步都要在台账上留下对应记录：

| 步 | SDLC | 台账动作 | 门 | 参考 |
|----|------|---------|----|------|
| 1 定位 | — | 读 AGENT.md；跑 validate，有错误先修 | validate 0 错 | §7 |
| 2 调研 | 需求 / 设计 | 用 CodeGraph 查 as-is，结论写进 SPEC「现状调研」 | 结论回源码核验 | spec-authoring §2 |
| 3 设计 | 设计 | 写 SPEC「全量实现设计」；大改写 design.md + ADR；交互逻辑附 IR | 用户或 reviewer 确认设计；开放决策走 SUP | spec-authoring §2、T8 |
| 4 拆卡 | 计划 | 原子任务卡 + `plan_ready` + preflight | preflight 报错由用户裁决 | T1、T2 |
| 5 影响分析 | 实现 | 每卡先跑 `codegraph impact`，结论写进「实施与验证记录」 | 有记录 | T3 |
| 6 实现 | 实现 | 一卡一 commit，逐文件编辑 | 规模合规、无越界 | T3 |
| 7 自验 | 实现 | fmt / test 结果逐名写进记录 | 本次新增失败为 0 | completion-gate G4 |
| 8 评审 | 集成 | AC 逐条反查、接线核验、意图复核 | G1–G8 | completion-gate |
| 9 交付归档 | 交付 | 交付核验 → 迁移状态 → validate | G5、G9；validate 0 错 | T4 / T5 |

小改（单卡、无接口变更）也走这 9 步，只是记录可以很短；不能跳过调研、影响分析和自验。

## 3. 状态模型

| 状态 | 进入条件 | 谁决定 |
|------|---------|--------|
| todo | 有 SPEC 并登记 | agent |
| todo + `plan_ready: true` | 调研、设计、任务卡齐全，preflight 无错（或用户裁决继续） | agent；preflight 报错时由用户裁决 |
| todo（暂停） | 用户决定暂缓 | 用户 |
| done（完工） | completion-gate.md G1–G9 全过，并记录在 SPEC | agent 逐条反查后执行 |
| done（回收归档） | 用户明确要求先归档、测试统一做；AC 不勾，写交接节 | **只能由用户决定** |
| deprecated | 范围剔除、被取代、被接管；必须写 `deprecated_reason` | 用户，或用户已裁决的接管方案 |

「测试绿」「卡片都做完」都不等于 done。拿不准时把 AC 反查结果给用户看，由用户定。
角色约束：reviewer 只写评审结论和证据，不写代码，也不迁移状态。

## 4. 状态迁移

动手前打开 [references/transitions.md](references/transitions.md) 对应小节，逐项做：

| 场景 | 清单 |
|------|------|
| 新建 SPEC（先按体检 H6 取号） | T1 |
| 规划就绪 / preflight | T2 |
| 开发中回写进度 | T3 |
| 完工（先过 [completion-gate.md](references/completion-gate.md)） | T4 |
| 按用户要求回收 | T5 |
| 废弃 | T6 |
| 多份 SPEC 合并接管 | T7 |
| 开放问题新建 / 裁决 | T8 |
| 开发线新开 / 关闭 | T9 |
| 重开（done → todo） | T10 |
| 撞号改号 | T11 |
| 暂停 / 恢复 | T12 |

所有迁移共有、也最容易漏的收尾：

- 改了哪本册，就把那本的 `updated` 改成今天；`totals` / `oq_totals` 按实际行数改。
- 文件移动后，`grep -rn '<日期>/<旧状态>/SPEC-xxx' docs --include=*.md` 修旧链接。
- 跑 `ncode docs validate`，0 错误再提交。登记改动和文件移动放在同一个 commit。

## 5. 写什么、写在哪

SPEC 各节写到什么程度见 [references/spec-authoring.md](references/spec-authoring.md)。要点：

| 内容 | 位置 |
|------|------|
| 用户原话、问题现象 | SPEC「目标 / 背景」（也是意图复核的对照物） |
| 不做什么、不能碰哪些文件 | SPEC「非目标」 |
| EARS 验收 | SPEC「需求规格（验收标准）」，编号 AC-NN |
| CodeGraph 调研结论 | SPEC「现状调研（CodeGraph）」 |
| 影响分析、接线、自验、交付、偏差 | SPEC「实施与验证记录」，按卡追加 |
| 完工证据 | SPEC「实施与验证记录」末尾的 COMPLETION-GATE 表 |
| 规格本身的变化 | SPEC「变更记录」 |
| 当前卡点（≤20 字） | AGENT 行标题末尾括号 |
| 用户裁决 | SUP 文件 + AGENT 开放问题表 |
| 长期规则 | AGENTS.md / 细则，不只留在 SPEC |
| 关键日志 | `<创建日期>/analysis/`，不只放 `/tmp` |

登记行写法：

- AGENT 行标题 = frontmatter.title + 可选括号卡点。测试数字、版本号、逐日进展不写进标题。
- DONE 行标题可附一句结论（如「按用户要求回收，29 条 AC 未勾」）。
- SUP 行「问题摘要」只写一句话。

## 6. 开放问题

- 一次只问一个问题。附上出处、默认处置、可选方案和你的建议。
- 只把用户原话能支持的内容写进 `user_decision`，不编参数、不编字段值。
- open 的 SUP 挂在 SPEC `related` 上时，preflight 会报 `SUP_OPEN_BLOCKS_SPEC`，先问用户。
- 开发中冒出新的开放决策：先停下来问，再按 T8 落成 SUP。subagent 不能替用户裁决。

## 7. 体检与漂移修复

开工前、收工前，或用户说「状态不对」「对一下账」时，按
[references/health-check.md](references/health-check.md) 跑 H1–H10（全部只读）。处置：

- **机械错误直接修**：计数、`updated`、path、登记行放错了册、旧链接、标题过长、SUP 表与文件不一致。
- **涉及状态判断的先问用户**：AC 全勾的 todo 要不要关、久未动的 todo 暂停还是废弃、
  done 但 AC 未勾又没有交接节的是否重开、open SUP 怎么裁决。一次问一个，附证据和建议。
- 修完再跑一次 validate。汇报时把「已修」和「待用户裁决」分开列。

## 8. Git 与并行 worktree

- 分支：`<type>/<slug>-<YYYYMMDD>`。一个任务一个分支，不在共享分支上攒改动。
- 提交：Conventional Commits + 中文描述 + SPEC ID，例如 `feat(core): <干什么>（SPEC-xxx TASK-NN）`、
  `docs(agent): 归档 <主题>（SPEC-xxx）`。一卡一 commit；fmt 收口可以单独提交 `chore(fmt)`。
- 只在用户要求时提交或推送。
- 同一天多个 worktree 都会建 SPEC / SUP，取号要把 `main` 和其它分支一起查（H6）；
  合并时撞号由后合入的一方改号（T11）。
- 两册是合并冲突高发区：解冲突时两边的行都保留，再按实际文件重算 `totals`，最后跑 validate。

## 反模式

- 只改 SPEC 的 status 或只移文件，不改登记册（或反过来）
- done / deprecated 行留在 AGENT.md，或 todo 写进 DONE.md
- 测试绿、卡片做完就翻 done，不过 COMPLETION-GATE；只有「源码存在」层证据就勾 AC
- agent 自己决定回收归档；为了归档去勾没验证过的 AC
- 没做 CodeGraph 调研就写设计；没跑 `impact` 就改符号；图里没命中就断言没有调用方
- 只换了 `~/.local/bin` 符号链接就当新逻辑已生效；验收报告不写实际运行的二进制 sha256
- 在旧 Demo 现场续跑验收，不新建空工作区
- 进度流水账写进登记标题；证据日志只放 `/tmp`
- 以为 validate 通过台账就健康了（它不查 `updated`、AC、标题、链接、证据）
- 为消掉 `[历史提示]` 去改旧 SPEC 的 ID 或文件名
- 把 resolved 的 SUP 行挪到 DONE.md；新 SUP 用 `impacts_tc`
- SPEC 换日期目录；扫描 inbox / refs / deprecated 全树
- 没有 SPEC 就编码；preflight / validate 报错不问用户就自行开工或停工
- 写脚本批量改台账或 SPEC
