---
name: docs-management
description: 维护本仓库 docs/agent 任务台账（AGENT.md 只登记 todo，DONE.md 归档 done/deprecated，SPEC 按创建日期目录三态管理，开放问题写 supplements）。负责查进度、建 SPEC、规划与 preflight、进度回写、完工/回收/废弃/接管的成套状态迁移，以及台账体检与漂移修复。
whenToUse: ① 查项目进度或某条开发线 / SPEC 的状态；② 开新功能前建 SPEC、拆任务卡、preflight；③ 开发中回写进度、勾 AC；④ 完工、按用户要求回收归档、废弃、合并接管；⑤ 开放问题澄清与 SUP 裁决；⑥ validate 报错、登记与实际不符、或用户说「状态不对 / 帮我对账」。
---

# Docs Management — docs/agent 台账维护

台账的真相是三处同时成立：**SPEC frontmatter.status = SPEC 所在状态目录 = 登记册**
（todo → AGENT.md；done / deprecated → DONE.md）。所有状态改动都是成套改动，做一半就是漂移。

## 0. 工具

| 命令 | 用途 |
|------|------|
| `ncode docs validate` | 只读对账两册、SPEC、SUP、开发线。`npm run spec:validate` 同义 |
| `ncode docs preflight SPEC-xxx` | 只读检查某个 todo SPEC 是否可开工（登记、plan_ready、任务卡、设计节、open SUP） |
| `ncode docs status` | 产品项目（`.specify/`）的文档阶段，**不是**本仓库台账 |
| `--family ver` | 产品版本台账（VER-xxx）；本仓库研发台账用默认 `spec` |
| `--docs-dir <PATH>` | 指定 docs/agent 目录，缺省取 `AGENT_DOCS_DIR` 或 `./docs/agent` |

- validate 只读，不会帮你改文件。末行「0 个错误」才算过；`[历史提示]` 是旧的重复编号，不修。
- validate **不查**：两册 `updated` 日期、登记标题是否和 frontmatter.title 相符、AC 勾选和状态是否
  匹配、相对链接是否随文件移动更新。这些靠本 skill 的迁移清单和体检兜住。
- 不写脚本批量改台账（仓库规范禁止）。逐文件编辑；文件移动用 `git mv`。

## 1. 目录与分册

| 位置 | 内容 |
|------|------|
| `AGENT.md` | 活动面：未关闭开发线、todo SPEC、开放问题表（含 resolved 行，校验只读这里）、Inbox、模块清单 |
| `DONE.md` | 归档：done / deprecated SPEC 行、已关闭开发线、「历史安排与复核」 |
| `<创建日期>/{todo,done,deprecated}/SPEC-*.md` | 唯一开发载体。**永不换日期目录**，只在同日期三态间移动 |
| `supplements/<pack>/SUP-*.md` | 用户裁决过的开放问题 |
| `inbox/`、`refs/`、`deprecated/` | 历史证据，**禁止全树扫描**，只经登记表或开发线入口按需进入 |
| `_templates/` | spec / supplement 模板。supplement 模板里的 `impacts_tc` 已废弃，用 `impacts_specs` |

DelveMind taskcard 机制 2026-10-14 已废弃，旧规范仅供溯源：
[references/legacy-delvemind-workflow.md](references/legacy-delvemind-workflow.md)。

## 2. 每次进入先做

1. 读 `AGENT.md`（只读这本，DONE.md 按需）。
2. 跑 `ncode docs validate`。有错误先修（见 §5），不要在已漂移的台账上叠新改动。
3. 用户问某个 SPEC，就读那份 SPEC 的 frontmatter、AC 勾选、最近的变更记录，以 SPEC 正文和
   代码为准判断真实进度，不以登记标题里的旧描述为准。

## 3. 状态模型

| 状态 | 进入条件 | 谁决定 |
|------|---------|--------|
| todo | 有全量 SPEC 并登记 | agent |
| todo + `plan_ready: true` | 设计节、原子任务卡齐全，preflight 无错（或用户裁决继续） | agent；preflight 报错时由用户裁决 |
| done（完工） | COMPLETION-GATE：每条 AC 有生产路径证据并已勾选，主链路与调用方已接线，SPEC 要求的全量测试 / Demo / 交付完成 | agent 逐条反查后执行 |
| done（回收归档） | 用户明确要求先归档、测试统一做；AC 不勾，SPEC 内写「开发归档与统一测试」交接节 | **只能由用户决定** |
| deprecated | 范围剔除、被取代、被接管；必须写 `deprecated_reason` | 用户（或用户已裁决的接管方案） |

「测试绿」「卡片都做完」不等于 done。不确定该不该关单时，把 AC 反查结果给用户看，由用户定。

## 4. 状态迁移

每种迁移的完整改动清单在 [references/transitions.md](references/transitions.md)，动手前打开对应小节逐项做：

| 场景 | 清单 |
|------|------|
| 新建 SPEC | T1（先按体检 H6 取号：本树三态目录、`main`、近期其它分支都要查） |
| 规划就绪 / preflight | T2 |
| 开发中回写进度 | T3：只改 SPEC 正文；AGENT 行仅在阶段变化时改括号卡点 |
| 完工 | T4 |
| 按用户要求回收 | T5 |
| 废弃 | T6 |
| 多个 SPEC 合并到一个 | T7 |
| 开放问题新建 / 裁决 | T8 |
| 开发线新开 / 关闭 | T9 |

每套迁移共有的收尾，最容易漏：

- 改了哪本册，就把那本 frontmatter 的 `updated` 改成今天；`totals` / `oq_totals` 按实际行数改。
- 文件从 todo 移走后，`grep -rn '<日期>/todo/SPEC-xxx' docs/agent --include=*.md` 修掉旧相对链接。
- 跑 `ncode docs validate`，0 错误再提交。登记改动和 SPEC 文件移动放在同一个 commit。

### 登记行写法

- AGENT 行标题 = frontmatter.title + 可选括号里一句当前卡点（≤20 字）。
  测试数字、交付版本号、逐日进展写进 SPEC「变更记录 / 实施进展」，不写进登记标题。
- DONE 行标题可附一句结论（如「按用户要求回收，29 条 AC 未勾」），保持一行可读。
- SUP 行「问题摘要」一句话；细节在 SUP 正文。

## 5. 体检与漂移修复

用户说「状态不对」「对一下账」，或开工前 / 收工前，按
[references/health-check.md](references/health-check.md) 跑 H1–H8（全部只读）。处置：

- **机械错误直接修**：计数、`updated`、path、登记行在错的册、旧链接、登记标题过长。
- **涉及状态判断的先问用户**：AC 全勾的 todo 要不要关、久未动的 todo 是否暂停或废弃、done 却
  AC 未勾又没交接节的是否退回、open SUP 的裁决。一次问一个，附证据和建议。
- 修完再跑一次 validate，把「已修」和「待用户裁决」分开汇报。

## 6. 开放问题

- 逐条问，一次一个；只把用户原话能支持的内容写进 `user_decision`，不编参数。
- open 的 SUP 挂在 SPEC `related` 上时，该 SPEC preflight 报 `SUP_OPEN_BLOCKS_SPEC`，
  把问题带给用户，由用户裁决。
- 开发中冒出新的开放决策：先问用户，再按 T8 落 SUP。

## 7. 并行 worktree

- 同一天多个 worktree 都会建 SPEC / SUP，取号必须连 `main` 和近期其它分支一起查（H6）。
  合并时撞号：后合入的一方改号（文件名、frontmatter、登记行、所有引用一起改）。
- 两册是合并冲突高发区：解冲突时两边的行都保留，再按实际文件重算 `totals`，跑 validate。

## 反模式

- 只改 SPEC 的 status 或只移文件，不改登记册（或反过来）
- 把 done / deprecated 行留在 AGENT.md，或把 todo 写进 DONE.md
- 自己判断「差不多了」就走回收归档；或为了归档去勾未验证的 AC
- 把进度流水账写进登记标题，导致标题和 SPEC 真实状态对不上
- 只看 validate 通过就认为台账健康（它不查 `updated`、AC 勾选、标题、相对链接）
- 为消掉 `[历史提示]` 去改旧 SPEC 的 ID 或文件名
- 把 resolved 的 SUP 行挪到 DONE.md（校验只读 AGENT.md 的开放问题表）
- 新 SUP 用 `impacts_tc` 关联 SPEC
- SPEC 换日期目录；扫描 inbox / refs / deprecated 全树
- 无 SPEC 直接编码；preflight / validate 报错不问用户就自行开工或停工
