# 状态迁移清单

每种迁移都是一组必须一起完成的改动，漏掉一项就是漂移（例如改了 SPEC、没改登记）。
做完一组后跑 `ncode docs validate`，0 错误再提交。路径都相对 `docs/agent/`。

通用规则：

- 文件移动用 `git mv`，保留历史；逐文件手工编辑，不写脚本批量改。
- 改了哪本登记册，就把那本 frontmatter 的 `updated` 改成今天。
- `totals` / `oq_totals` 按迁移后的实际行数改，不凭印象加减。
- 每次迁移单独提交一个 commit，提交信息格式见各节末尾。
  通用格式：`docs(agent): <中文描述>（SPEC-xxx）`，结尾带当前会话要求的署名行。

## T1 新建 SPEC（→ todo）

1. 按 health-check H6 取号。
2. 建 `<今天>/todo/SPEC-YYYYMMDD-NN-<slug>.md`，按 spec-authoring.md 写。
   frontmatter：`status: todo`、`created: <今天>`、`completed: null`、`plan_ready: false`。
3. AGENT.md「功能规格总览」加一行：status=todo，completed=`-`，path 指向 todo 文件。
4. AGENT.md frontmatter：`totals.todo` 按实际行数改，`updated: <今天>`。
5. 属于某条开发线的，在「开发线总览」该线的状态列写上本 SPEC。
6. 有开放决策时先按 T8 建 SUP，并写进本 SPEC 的 `related`。

提交：`docs(agent): 登记 <主题> 规格（SPEC-xxx）`

## T2 规划就绪（plan_ready）

1. 「现状调研（CodeGraph）」「全量实现设计」「原子任务卡」三节写完（spec-authoring.md §2）。
2. `related` 里的 SUP 都不是 open。
3. 设 `plan_ready: true`，运行 `ncode docs preflight SPEC-xxx`。
4. preflight 报错：把报告原样给用户，由用户裁决继续、修正还是放弃。用户说继续就继续，
   并在「实施与验证记录」写一行「preflight 报 X，用户裁决继续」。

提交：`docs(spec): 完成 <主题> 任务拆解（SPEC-xxx）`

## T3 进度回写（仍是 todo）

1. 每张卡完成后，在 SPEC「实施与验证记录」追加：影响分析、接线、自验、偏差
   （格式见 spec-authoring.md）。代码 commit 和这条记录可以放在同一个提交里。
2. AC 的勾选只在过了 completion-gate.md G1 的那一条上做，不随卡片进度提前勾。
3. 阶段变化时（如「实现完成，待全量测试」），只改 AGENT 行标题末尾的括号卡点（≤20 字）
   和 `updated`。测试数字、交付版本号不写进登记标题。

提交：代码卡 `<type>(<scope>): <中文描述>（SPEC-xxx TASK-NN）`；纯记录 `docs(spec): …`

## T4 完工（todo → done）

前置：completion-gate.md 的 G1–G9 全部通过，记录已经写进 SPEC。

1. `git mv <日期>/todo/<文件> <日期>/done/<文件>`（日期目录不变）。
2. frontmatter：`status: done`、`completed: <今天>`。
3. AGENT.md 删除该行；DONE.md「功能规格归档」表按 created 倒序（新日期在上）插入该行：
   status=done，completed 填今天，path 改为 done 路径，标题可附一句结论。
4. 两册的 `totals` 和 `updated`。
5. 修旧链接：`grep -rn '<日期>/todo/SPEC-xxx' docs --include=*.md`，把命中的相对链接
   （SUP 的 `source_paths`、其它 SPEC、开发线入口、design 文档）改成 done 路径。
6. 所属开发线随之关闭的，整行迁到 DONE.md「已关闭开发线」（T9）。

提交：`docs(agent): 归档 <主题>（SPEC-xxx）`

## T5 回收归档（todo → done，AC 未全过）

**只有用户明确要求时**才能走这条，例如「先归档，测试统一做」「按我的裁定归档」。
agent 自己判断「差不多了」不算。

先做 T4 的 1–6 步，另外：

- 未通过 COMPLETION-GATE 的 AC 保持不勾，不能为了归档去勾。
- SPEC 正文在「全量实现设计」之前加一节：

  ```markdown
  ## 开发归档与统一测试

  YYYY-MM-DD 按用户要求回收。`frontmatter.status`、同日期 `done/` 目录和 `DONE.md` 一致。

  待统一测试：

  | 项 | 待执行验证 |
  |---|---|
  | AC-NN、TASK-NN | <具体要跑的 Demo / 全量测试 / 核对> |

  已有证据见「实施与验证记录」。
  ```

- DONE.md 登记标题括号里写「按用户要求回收，N 条 AC 未勾，待统一测试」。
- DONE.md「历史安排与复核」加一节 `### <今天> <主题>`，一两句写清回收了哪些、还剩什么。
  同一天回收多个 SPEC 可以合成一节。

提交：`docs(agent): 按用户要求回收 <主题>，测试待统一执行（SPEC-xxx）`

## T6 废弃（todo → deprecated）

前置：用户决定，或用户已裁决的接管方案（T7）。

1. `git mv` 到同日期的 `deprecated/`。
2. frontmatter：`status: deprecated`、`deprecated_reason: <原因>`、`completed: null`。
3. AGENT.md 删行；DONE.md 归档表插入一行：status=deprecated，completed=`-`，标题括号写原因。
4. 两册的 `totals` 和 `updated`。
5. 同 T4 第 5 步修旧链接。

提交：`docs(agent): 废弃 <主题>（SPEC-xxx，<原因>）`

## T7 合并接管（多个 SPEC → 一个）

1. 接管方（新建或既有）的 `related` 写上全部被接管 SPEC，正文写明各自并入了哪条 AC。
2. 接管方「变更记录」加一行，说明接管范围。
3. 被接管方逐个走 T6，`deprecated_reason: 由 SPEC-xxx 接管（<裁决来源>，<日期>）；<并入说明>`。
4. 有用户裁决的，裁决写进 SUP（T8），被接管方的原因里引用该 SUP。

提交：`docs(agent): <主题> 由 SPEC-xxx 接管（SPEC-aaa 等 N 份）`

## T8 开放问题（SUP）

新建（open）：

1. 按 H6 取号（SUP 版本），建 `supplements/<pack>/SUP-YYYYMMDD-NN-<slug>.md`。
2. frontmatter 用 `impacts_specs: [SPEC-xxx]` 关联 SPEC。`impacts_tc` 是废弃 schema，
   保留 `impacts_tc: []` 无妨，但不往里写。`status: open`、`decided: null`、`user_decision: null`。
3. AGENT.md「开放问题总览」加行，`oq_totals` 按实际改。受影响 SPEC 的 `related` 加上该 SUP。

裁决（open → resolved / deferred / waived）：

1. 一次只问用户一个问题。呈现：问题摘要、出处、默认处置、可选方案、你的建议。
2. 只把用户原话能支持的内容写进 `user_decision`，不编参数。
3. SUP frontmatter：`status`、`decided: <今天>`、`user_decision`；正文「用户决策」表补全。
4. AGENT.md 开放问题行同步 status 和 decided；`oq_totals` 按实际改。
5. 开放问题表只在 AGENT.md 里被校验：被任何 SPEC `related` 引用的 SUP 都必须留在这张表里。
   resolved 行不能挪到 DONE.md，「问题摘要」保持一句话。

提交：`docs(agent): 记录 <问题> 的用户裁决（SUP-xxx）`

## T9 开发线

- 新开：AGENT.md「开发线总览」加行，计划入口路径必须真实存在。
- 关闭：状态写 done / deprecated，整行迁到 DONE.md「已关闭开发线」，附一句收尾证据。
- 线的状态列必须与关联 SPEC 的登记状态一致（validate 的 `DEV_LINE_*` 会查）。

## T10 重开（done → todo）

前置：发现已归档的 SPEC 实际没完成（H3 命中、回归失败、用户指出），且用户同意重开。
如果只是需要新功能，建新 SPEC，不要重开旧的。

1. `git mv <日期>/done/<文件> <日期>/todo/<文件>`。
2. frontmatter：`status: todo`、`completed: null`；`plan_ready` 视剩余任务卡是否完整决定。
3. DONE.md 删行；AGENT.md 加回该行，括号卡点写「重开：<原因>」。
4. SPEC「变更记录」加一行写明重开原因和日期；回收时加的「开发归档与统一测试」节保留，
   作为剩余工作清单。
5. 两册的 `totals` 和 `updated`；反向修旧链接（done → todo 路径）。

提交：`docs(agent): 重开 <主题>（SPEC-xxx，<原因>）`

## T11 撞号改号

前置：validate 报 `SPEC_ID_CONFLICT`，或合并后两个新文件用了同一个号。历史提示里的旧重复号不改。

1. 由**后合入**的一方改号。按 H6 取新号。
2. `git mv` 改文件名；frontmatter `spec_id` 改新号。
3. 登记行、所有 SPEC 的 `related`、SUP 的 `impacts_specs` / `source_paths`、开发线、
   提交信息以外的文档引用，全部改成新号：`grep -rn 'SPEC-旧号' docs`。
   只改指向被改号这份文件的引用，另一份同号文件的引用不能动，要逐条看上下文。
4. SPEC「变更记录」写明「由 SPEC-旧号 改号，原因：撞号」。

提交：`docs(agent): SPEC-旧号 撞号改为 SPEC-新号`

## T12 暂停与恢复（状态仍是 todo）

用户决定暂缓但不废弃时：

1. AGENT 行括号卡点写「暂停：<原因>，<日期>」。
2. SPEC「实施与验证记录」追加一行：暂停原因、恢复条件、做到哪一步。
3. 恢复时把卡点改回当前阶段，记录里写一行「恢复」。

暂停超过一个月的，体检 H8 会列出来，届时问用户继续暂停还是废弃。
