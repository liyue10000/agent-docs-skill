# 状态迁移清单

每种迁移都是一组必须一起完成的改动。漏一项就会出现「SPEC 文件改了、登记没改」这类漂移。
做完一组再跑 `ncode docs validate`。路径都相对 `docs/agent/`。

文件移动用 `git mv`，保留历史。

## T1 新建 SPEC（→ todo）

1. 按 health-check H6 取号。
2. `<今天>/todo/SPEC-YYYYMMDD-NN-<slug>.md`，从 `_templates/spec.template.md` 起稿。
   frontmatter：`status: todo`、`created: <今天>`、`completed: null`、`plan_ready: false`。
3. AGENT.md「功能规格总览」加一行，status=todo，completed=`-`，path 指向 todo 文件。
4. AGENT.md frontmatter：`totals.todo +1`，`updated: <今天>`。
5. 若归属某条开发线，在「开发线总览」该线的状态列写上本 SPEC。

## T2 规划就绪（plan_ready）

1. 写完「全量实现设计」和 `## 原子任务卡`（TASK-NN，八个字段齐全，依赖无环）。
2. 相关开放问题都不是 open。
3. `plan_ready: true` → `ncode docs preflight SPEC-xxx`。报错时把报告给用户，由用户裁决。

## T3 进度回写（仍是 todo）

只改 SPEC 正文：勾选已经有生产路径证据的 AC / 任务卡、在「变更记录」或「实施进展」追加一行
（日期 + 做了什么 + 证据位置）。

AGENT.md 只在**阶段变化**时改一处：该行标题末尾的括号卡点（≤20 字，如「待全量测试」
「待用户裁决 SUP-xxx」），并改 `updated`。不要把测试数字、交付版本号、长叙述堆进登记标题。

## T4 完工（todo → done）

前置：COMPLETION-GATE 通过——每条 AC 都有生产路径证据并已勾选；主链路和业务调用方已接线；
SPEC 要求的全量测试 / Demo / 交付已完成。

1. `git mv <日期>/todo/<文件> <日期>/done/<文件>`（日期目录不变）。
2. frontmatter：`status: done`、`completed: <今天>`。
3. AGENT.md 删除该行；DONE.md「功能规格归档」表按 created 倒序（新日期在上）插入该行
   （status=done、completed 填今天、path 改为 done 路径，标题可附一句结论）。
4. 两册 `totals`：AGENT `todo -1`、`done +1`；DONE.md 若有 totals 同步；两册 `updated: <今天>`。
5. 文件里引用该 SPEC 旧 todo 路径的相对链接（SUP 的 `source_paths`、其它 SPEC、开发线入口）
   改成 done 路径：`grep -rn '<日期>/todo/SPEC-xxx' docs/agent --include=*.md`。
6. 所属开发线若随之关闭，整行迁 DONE.md「已关闭开发线」。

## T5 回收归档（todo → done，AC 未全过）

**只有用户明确要求**时才能走这条（如「先归档，测试统一做」「按用户裁定归档」）。
自己判断「差不多了」不算。

在 T4 的 1–6 之外：

- AC 保持未勾，不为了归档去勾选。
- SPEC 正文在「全量实现设计」之前加 `## 开发归档与统一测试`：写回收日期与「按用户要求」、
  一张「待统一测试」表（项 | 待执行验证），已有证据的位置。
- DONE.md 登记标题括号里写明「按用户要求回收，X 条 AC 未勾，待统一测试」。
- DONE.md「历史安排与复核」加一节 `### <今天> <主题>`，一两句说明回收了哪些、剩什么。
  多个 SPEC 同日回收可合一节。

## T6 废弃（todo → deprecated）

1. `git mv` 到同日期的 `deprecated/`。
2. frontmatter：`status: deprecated`、`deprecated_reason: <原因>`、`completed: null`。
3. AGENT.md 删行；DONE.md 归档表插入一行（status=deprecated、completed=`-`，标题括号写原因）。
4. totals：AGENT `todo -1`、`deprecated +1`；两册 `updated`。
5. 同 T4 第 5 步修相对链接。

## T7 合并接管（多个 SPEC → 一个）

1. 接管方（新建或既有）的 `related` 写上被接管的全部 SPEC ID，正文写明各自并入哪条 AC。
2. 被接管方逐个走 T6，`deprecated_reason: 由 SPEC-xxx 接管（<裁决来源>，<日期>）；<并入说明>`。
3. 有用户裁决的，裁决写进 SUP（T8），被接管方原因里引用该 SUP。

## T8 开放问题（SUP）

新建（open）：

1. 按 H6 取号，`supplements/<pack>/SUP-YYYYMMDD-NN-<slug>.md`。
2. frontmatter 用 `impacts_specs: [SPEC-xxx]`（`_templates/supplement.template.md` 里的
   `impacts_tc` 是废弃 schema，新文件不用；保留 `impacts_tc: []` 无妨）。
   `status: open`、`decided: null`、`user_decision: null`。
3. AGENT.md「开放问题总览」加行，`oq_totals.open +1`。受影响 SPEC 的 `related` 加上该 SUP。

裁决（open → resolved / deferred / waived）：

1. **只写用户原话能支持的结论**，一次只问一个问题。
2. SUP frontmatter：`status`、`decided: <今天>`、`user_decision`。正文「用户决策」表补全。
3. AGENT.md 开放问题行同步 status 和 decided；`oq_totals` 调整。
4. 开放问题表只在 AGENT.md 里被校验，resolved 行**不能**挪到 DONE.md；保持「问题摘要」简短。

## T9 开发线

- 新线：AGENT.md「开发线总览」加行，入口路径必须真实存在。
- 关闭：状态写 done / deprecated，整行迁 DONE.md「已关闭开发线」，附一句收尾证据。
- 线的状态列与其关联 SPEC 的登记状态要一致（validate 的 `DEV_LINE_*` 会查）。
