---
name: docs-management
description: Coding agent 初始化、文档驱动开发与强制文档维护。用于接手项目时读取 AGENT.md、功能开发前创建或读取实现 spec，以及开发完成后同步状态、索引和模块文档。
---

# Docs Management - 文档驱动开发与自动维护

让 coding agent 在开发时自动遵循项目文档规范，实现文档驱动开发（doc-driven）与开发完成后的强制文档回写。

## 核心职责

1. **初始化（Bootstrap）**：会话开始时建立对文档体系与项目现状的认知
2. **文档驱动开发**：不凭空开发，先有/先读 spec，按全量规格编码
3. **强制维护（HARD-GATE）**：完成后必须回写状态、移动文件、更新索引

## 使用场景

- **场景 A**：新会话接手项目 → 调用本 skill 初始化
- **场景 B**：开始实现某功能 → 调用本 skill 定位/创建 spec
- **场景 C**：开发完成、测试通过 → 调用本 skill 回写文档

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
  - 这是编码的**唯一依据**，严格按「全量实现设计」+「涉及文件清单」编码

- [ ] **B2b. 新功能 → 创建全量规格 spec**
  - 用 `_templates/spec.template.md` 在 `<今天日期>/todo/` 创建新 spec
  - `spec_id` 格式：`SPEC-YYYYMMDD-NN`（查 AGENT.md 确定当天最大 NN，+1）
  - 文件名：`<spec-id>-<feature-kebab>.md`
  - frontmatter 填充：`status: todo`, `created: <今天>`, `module: <关联模块>`
  - **写全量实现设计**：数据模型、接口定义、核心逻辑、错误处理、边界条件、涉及文件清单、测试要求
  - 同步在 `AGENT.md` 状态总览表加一行，`totals.todo` +1

- [ ] **B3. 读取关联模块文档**
  - 读 `modules/<module>.md` 理解该模块当前接口、设计决策、依赖关系
  - 确保新实现与模块现有设计一致

- [ ] **B4. 开始编码**
  - 严格按 spec 的「涉及文件清单」创建/修改文件
  - 接口签名、类型定义与 spec 一致
  - 边界条件、错误处理按 spec 实现

### C. 开发完成后（HARD GATE，不可跳过）

<HARD-GATE>
开发完成、测试通过后，必须执行以下所有步骤才能宣布任务完成。缺一不可。
</HARD-GATE>

- [ ] **C1. 勾选 spec 验收标准**
  - 打开对应 spec 文件
  - 逐项勾选「需求规格（验收标准）」中的 checkbox：`- [ ]` → `- [x]`

- [ ] **C2. 补全 spec 内容**
  - 「涉及文件清单」：标注实际创建/修改的文件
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
  - 运行 `npx agent-docs validate`（或 `npm run spec:validate`）确认通过

- [ ] **C8. 宣布完成**
  - 向用户报告：功能已实现并完成文档回写，spec 路径 `<path>`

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
```

手动步骤：

1. 创建目录骨架：
```bash
mkdir -p docs/agent/{_templates,modules,$(date +%Y-%m-%d)/{todo,done,deprecated}}
```
2. 从本包 `templates/` 复制 AGENT.md、README.md、spec/module 模板
3. 基于项目 README / 目录结构生成 `modules/*.md`
4. 安装 skill：`npx agent-docs install-skill`（Cursor 用 `--cursor`）

## 关键原则

- **AGENT.md 是唯一入口**：AI 每次先读它，禁止全树扫描 `find` / `glob`
- **spec 是编码唯一依据**：不按 spec 编码 = 违反规范
- **三处一致**：frontmatter.status、文件路径、AGENT.md 表，必须同步
- **日期目录不变**：文件永远留在创建日期目录下，只改 `todo / done / deprecated` 子目录
- **完成 = HARD-GATE**：测试通过后必须完成 C1-C8 全部步骤

## 反模式（禁止）

❌ 跳过初始化直接开发  
❌ 不读 spec 就编码  
❌ 开发完成后忘记移动文件  
❌ 只改 spec frontmatter 不更新 AGENT.md  
❌ 只改 AGENT.md 不更新模块文档  
❌ 文件移动到其他日期目录  

## Swarm 场景下的 Spec 使用（可选）

多 agent 协作时，spec 是团队共享的真相来源：

1. 每个 agent 开始工作前必须先读取对应 spec（不凭空开发）
2. agent 间传递 `spec_id`（字符串），而非完整 spec 内容
3. Coder / Tester 完成后，由 Reviewer 统一执行 HARD-GATE 回写

## 示例工作流

```
用户：实现用户会话持久化

AI：
1. [A 初始化] 读 AGENT.md
2. [B2b] 创建 SPEC-YYYYMMDD-01-session-persistence.md
3. [按 spec 编码]
4. [测试通过]
5. [C1-C8] 勾选 → 移动 done/ → 更新 AGENT.md + module
6. 报告：✓ 已实现并完成文档回写
```

---

**文档位置**：`docs/agent/`  
**模板位置**：`docs/agent/_templates/`  
**规范详情**：`docs/agent/README.md`  
**验证命令**：`npx agent-docs validate`
