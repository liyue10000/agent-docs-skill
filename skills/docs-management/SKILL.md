---
name: docs-management
description: Coding agent 初始化 + 文档驱动开发 + 强制文档维护。任何开发前必读 AGENT.md，按 spec 与原子任务卡编码，完成后回写状态。
whenToUse: ① 接手项目做任何开发前（初始化）；② 开始功能开发前（建/读 spec + preflight）；③ 完成开发后（完工判定 + 回写维护）
---

# Docs Management - 文档驱动开发与自动维护

让 coding agent 在开发时自动遵循项目文档规范，实现文档驱动开发（doc-driven）与开发完成后的强制文档回写。

## 核心职责

1. **初始化（Bootstrap）**：会话开始时建立对文档体系与项目现状的认知
2. **原子任务规划（PLANNING-GATE）**：把 implementation plan 解析为原子任务卡，通过 preflight 后才可编码
3. **文档驱动开发**：不凭空开发，严格按任务卡的依赖顺序执行
4. **完工判定（COMPLETION-GATE）**：勾选验收 / 移入 `done/` 前，确认主链路真实落地，禁止假完成
5. **强制维护（HARD-GATE）**：通过完工判定后必须回写状态、移动文件、更新索引

## 使用场景

- **场景 A**：新会话接手项目 → 调用本 skill 初始化
- **场景 B**：开始实现某功能 → 调用本 skill 定位/创建 spec → preflight
- **场景 D**：收到 DelveMind 原子包 → `ingest` → 读 Inbox/状态表 → 核对 → preflight → 开发

## Checklist（逐项执行）

<CHECKLIST>
### A. 初始化（每个开发会话首次进入项目时）

- [ ] **A1. 读取规范本身**
  - 读 `docs/agent/README.md` 理解文档体系运作方式
  - 读 `docs/agent/_templates/spec.template.md` 和 `module.template.md` 了解模板结构

- [ ] **A2. 读取项目现状**
  - 读 `docs/agent/AGENT.md` → 掌握 `totals`、全部 spec 状态、模块清单
  - 如果 `docs/agent/` 不存在 → 运行 `npx agent-docs init` 或按「首次初始化」节创建骨架

- [ ] **A3. 确认理解**
  - 在内部确认：我知道有哪些模块、哪些功能在 todo/done、当前 totals 是什么

### B. 开发开始前（文档驱动）

- [ ] **B1. 在 AGENT.md 定位相关 spec 和 module**
  - 搜索 `AGENT.md` 状态总览表，找是否已有相关 spec
  - 记下关联的 `module` 字段

- [ ] **B2a. 已有 todo spec → 精确读取作为编码依据**
  - 按 `AGENT.md` 表中的 `path` 精确读取该 spec
  - 这是规划的**唯一依据**，必须先核对「全量实现设计」与「原子任务卡」一致

- [ ] **B2b. 新功能 → 创建全量规格 spec**
  - 用 `_templates/spec.template.md` 在 `<今天日期>/todo/` 创建新 spec
  - `spec_id` 格式：`SPEC-YYYYMMDD-NN`（查 AGENT.md 确定当天最大 NN，+1）
  - 文件名：`<spec-id>-<feature-kebab>.md`
  - frontmatter 填充：`status: todo`, `created: <今天>`, `module: <关联模块>`, `plan_ready: false`
  - **写全量实现设计**：数据模型、接口定义、核心逻辑、错误处理、边界条件、涉及文件清单、测试要求
  - 同步在 `AGENT.md` 状态总览表加一行，`totals.todo` +1

- [ ] **B3. 读取关联模块文档**
  - 读 `modules/<module>.md` 理解该模块当前接口、设计决策、依赖关系
  - 确保 implementation plan 与模块现有设计一致

- [ ] **B4. 将 implementation plan 解析为原子任务卡（PLANNING-GATE）**
  - 在 spec 的「原子任务卡」章节创建 `TASK-NN` 卡片，不能只在聊天消息或临时 plan 中拆分
  - 每张卡必须填写：目标、输入、输出、涉及文件、依赖、执行步骤、完成标准、验证命令
  - 一张卡只允许一个主要结果，并且必须可独立执行、独立验证；若同时改变多个不相关行为，继续拆分
  - 依赖必须只引用本 spec 内存在的 TASK ID，形成无环有向图
  - 必须覆盖 implementation plan 的全部实现内容、测试和必要文档，且不得添加超出 spec 的工作
  - 禁止模糊卡片：如“实现功能”“修改相关文件”“处理异常”“完成全部测试”

- [ ] **B5. 审查任务粒度并标记计划就绪**
  - 逐卡检查：单一输出、精确文件、明确步骤、客观完成标准、可运行验证命令
  - 检查任务之间没有遗漏、重叠、未知依赖或循环依赖
  - 仅在全部检查通过后，将 spec frontmatter 的 `plan_ready` 改为 `true`

- [ ] **B6. 执行开工前机器门禁（不可跳过）**
  - 运行 `npm run spec:preflight -- <spec_id>`（由初始化生成的项目本地 `.agent-docs` 运行时执行）
  - 如果命令失败，必须回到 B4/B5 修复 spec；禁止通过口头说明、自行判断或先写代码后补卡片绕过

<PLANNING-GATE>
在 `preflight` 返回成功之前，不得创建或修改任何实现代码、测试代码、迁移文件或运行会改变项目状态的实现命令。允许的动作仅限读取、分析和完善 spec/module 文档。
</PLANNING-GATE>

- [ ] **B7. 按依赖顺序开始执行任务卡**
  - 每次只执行一张依赖已满足的任务卡，严格限制在卡片列出的文件与输出内
  - 完成一张卡后立即运行该卡的验证命令并记录结果，再开始下一张
  - 接口签名、边界条件和错误处理必须与 spec 一致；发现 spec 错误先停止编码并修订计划

### C. 开发完成后（COMPLETION-GATE + HARD-GATE，不可跳过）

<COMPLETION-GATE>
测试通过 ≠ 可以移入 done。勾选验收项或执行 C1–C8 之前，必须先通过下列完工判定。任一项失败 → 保持 `todo`，或缩小 Spec 验收范围后再判定；禁止宣布「开发闭环已完成」。
</COMPLETION-GATE>

- [ ] **C0. 完工判定（禁止假完成）**
  - **逐条验收反查**：对「需求规格（验收标准）」每一项指出生产路径证据（调用链、路由、UI 入口、配置接线等）；禁止用「全量测试通过」替代逐条反查
  - **主链路接线**：类型 / helper / 单测已有但生产主链路未接线 → **未完成**，不得勾选对应验收项
  - **业务调用方**：每个新增公共/关键符号至少有一处非 `tests/**` 的调用方；若确为「仅库导出、由下游接线」，须在验收项中显式缩小范围并写明，不得按「功能已上线」勾选
  - **副作用有读取方**：gate、retry、sticky、cache、legacy flag、中间件等副作用，须确认存在触发或读取方；无人消费的死代码不算完成
  - 项目若提供代码图 / 引用分析工具（如 Codegraph）或根目录 `AGENTS.md` 的完工细则，优先按项目细则执行；无则按本条通用规则自检

- [ ] **C1. 勾选 spec 验收标准**
  - 仅对 C0 已证实的项勾选：`- [ ]` → `- [x]`
  - 同步勾选「测试要求」中已满足的项；未满足的项不得勾选

- [ ] **C2. 补全 spec 内容**
  - 「涉及文件清单」：标注实际创建/修改的文件
  - 「原子任务卡」：确认每张任务卡的完成标准和验证命令均已满足
  - 「变更记录」：追加一条：`| <今天> | <spec_id> | 实现完成 |`

- [ ] **C3. 移动文件到 done/**
  - 将 spec 文件从 `<创建日期>/todo/` 移动到 `<创建日期>/done/`
  - **注意**：日期目录不变（永远是创建日期），只改状态子目录

- [ ] **C4. 更新 spec frontmatter**
  - `status: done`
  - `completed: <今天日期>`

- [ ] **C5. 更新 AGENT.md**
  - 在状态总览表找到该 spec_id 行，修改：
    - `status` 列 → `done`
    - `completed` 列 → `<今天日期>`
    - `path` 列 → `<创建日期>/done/<spec-id>-<feature>.md`
  - 更新 `totals` 计数：`todo` -1, `done` +1
  - 更新 `updated` 字段为今天

- [ ] **C6. 更新模块文档**
  - 打开 `modules/<module>.md`
  - **公共接口/契约** 节：如果新增/修改了公共接口，同步更新这里的签名
  - **变更历史** 节：追加一条：`| <今天> | <spec_id> | <变更摘要一句话> |`
  - frontmatter `implemented_specs` 数组追加该 `spec_id`
  - `updated` 字段改为今天

- [ ] **C7. 自检（三处一致性）**
  - spec 文件 frontmatter 的 `status` == `done`
  - spec 文件实际路径在 `<日期>/done/` 下
  - AGENT.md 表中该行 `status` == `done`，`path` 指向 `done/` 目录
  - 运行 `npm run spec:validate`（或 `npx agent-docs validate`）确认通过

- [ ] **C8. 宣布完成**
  - 向用户报告：功能已实现并完成文档回写，spec 路径 `<path>`
  - 若 C0 未通过：明确报告未闭合项，**不要**声称开发闭环已完成

## DelveMind 原子包摄入（外部文档）

- [ ] **E1. 摄入包**
  - 运行 `agent-docs ingest <delvemind.zip|dir> [--module imported] [--docs-dir docs/agent]`
  - 只读 `AGENT.md` 的 **来源包（Inbox）** 表与 **状态总览** 表定位新 todo，**禁止扫描 `inbox/` 树**

- [ ] **E2. 核对并开工**
  - 对每个新 SPEC：核对「原子任务卡」字段与 DelveMind 原卡一致
  - 补全「涉及文件清单」映射到本仓库路径
  - `plan_ready: true` 后运行 `npm run spec:preflight -- <spec_id>`

- [ ] **E3. 按常规定义开发**
  - 通过 preflight 后按 B7 → C0 → C1–C8 执行（与手写 spec 相同）

## 废弃流程（功能不再使用时）

- [ ] **D1.** 移动文件到 `<日期>/deprecated/`
- [ ] **D2.** frontmatter：`status: deprecated`，填写 `deprecated_reason`
- [ ] **D3.** 更新 AGENT.md 表与 totals
- [ ] **D4.** 模块文档变更历史标注废弃

## 首次初始化（项目尚无 docs/agent/ 时）

推荐：

```bash
npx agent-docs init
# 或本地：node path/to/agent-docs/bin/agent-docs.js init
# 仅安装 PATH 命令：npm run install:cli  /  agent-docs install-cli
```

手动步骤：

1. 创建目录骨架：
```bash
mkdir -p docs/agent/{_templates,modules,$(date +%Y-%m-%d)/{todo,done,deprecated}}
```
2. 从本包 `templates/` 复制 AGENT.md、README.md、spec/module 模板
3. 基于项目 README / 目录结构生成 `modules/*.md`
4. 安装 skill：`npx agent-docs install-skill`（Cursor 用 `--cursor`；个人目录用 `--personal`）

## 关键原则

- **AGENT.md 是唯一入口**：AI 每次先读它，禁止全树扫描 `find` / `glob`
- **spec 是编码唯一依据**：不按 spec 编码 = 违反规范
- **原子任务卡是执行唯一入口**：implementation plan 未拆卡或 preflight 未通过，禁止开工
- **主链路落地才算完成**：仅有类型/helper/单测、无生产接线 = 假完成，禁止移入 `done/`
- **三处一致**：frontmatter.status、文件路径、AGENT.md 表，必须同步
- **日期目录不变**：文件永远留在创建日期目录下，只改 `todo / done / deprecated` 子目录
- **完成 = C0 + HARD-GATE**：测试通过后必须先过完工判定，再完成 C1–C8

## 反模式（禁止）

❌ 跳过初始化直接开发  
❌ 不读 spec 就编码  
❌ 只写粗粒度 implementation plan，不拆原子任务卡  
❌ preflight 未通过就先改代码、事后补计划  
❌ 用“实现功能/修改相关文件/统一测试”等模糊任务绕过原子化  
❌ 开发完成后忘记移动文件  
❌ 只改 spec frontmatter 不更新 AGENT.md  
❌ 只改 AGENT.md 不更新模块文档  
❌ 文件移动到其他日期目录  
❌ **假完成**：类型/helper/单测已有、生产主链路未接线，却勾选验收项并移入 `done/`  
❌ 用「全量测试通过」替代逐条验收反查  
❌ 收到 DelveMind 包后 glob 扫描 `inbox/` 而非读 AGENT.md Inbox 表  

## Swarm 场景下的 Spec 使用（可选）

多 agent 协作时，spec 是团队共享的真相来源：

1. 每个 agent 开始工作前必须先读取对应 spec（不凭空开发）
2. agent 间传递 `spec_id`（字符串），而非完整 spec 内容
3. Coder / Tester 完成后，由 Reviewer 统一执行 **C0 完工判定 + HARD-GATE** 回写

## 示例工作流

```
用户：实现用户会话持久化

AI：
1. [A 初始化] 读 AGENT.md
2. [B2b] 创建 SPEC-YYYYMMDD-01-session-persistence.md
3. [B4-B5] 将 implementation plan 拆为 TASK-01..N 原子任务卡，plan_ready=true
4. [B6] agent-docs preflight SPEC-YYYYMMDD-01（必须通过）
5. [B7] 按依赖顺序逐卡实现并逐卡验证
6. [C0] 逐条验收反查 + 确认主链路/业务调用方
7. [C1-C8] 勾选 → 移动 done/ → 更新 AGENT.md + module
8. 报告：✓ 已实现并完成文档回写
```

---

**文档位置**：`docs/agent/`  
**模板位置**：`docs/agent/_templates/`  
**规范详情**：`docs/agent/README.md`  
**验证命令**：`npm run spec:validate` / `npx agent-docs validate`  
**开工门禁**：`npm run spec:preflight -- <spec-id>`
