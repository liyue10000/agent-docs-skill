---
spec_id: SPEC-20260727-01
title: 开工前原子任务规划门禁
status: done
module: workflow
created: 2026-07-27
completed: 2026-07-27
deprecated_reason: null
related: []
plan_ready: true
---

# 开工前原子任务规划门禁

## 目标 / 背景

现有工具只要求 AI 创建或读取完整 implementation spec，但“全量实现设计”仍可停留在粗粒度描述。校验器只检查文档状态一致性，没有开工前检查，因此 AI 可以不解析实现计划、不拆任务就直接编码。需要增加强制 planning gate：AI 必须先把 implementation plan 转换为有明确输入、输出、依赖、文件范围和验证方式的原子任务卡，并通过 CLI preflight 后才能开始首个代码任务。

## 需求规格（验收标准）

- [x] spec 模板包含 `plan_ready` 和“原子任务卡”章节，并规定统一字段。
- [x] docs-management skill 明确禁止在任务卡未拆分、未通过 preflight 时编码。
- [x] CLI 提供 `agent-docs preflight <spec-id>`，可校验任务卡完整性、ID 唯一性、依赖存在性及依赖环。
- [x] preflight 对缺失计划、空泛任务卡、未知 spec 和非 todo spec 返回非零状态。
- [x] 初始化安装项目本地 `.agent-docs` 运行时，门禁不依赖全局 binary 或临时 npx cache。
- [x] 测试覆盖成功及主要失败路径，README 与设计文档同步更新。

## 全量实现设计

### 数据模型 / Schema 变更

spec frontmatter 新增 `plan_ready: true | false`。spec 正文新增 `## 原子任务卡`，每张卡使用三级标题 `### TASK-NN: <动作型标题>`，并包含以下列表字段：`目标`、`输入`、`输出`、`涉及文件`、`依赖`、`执行步骤`、`完成标准`、`验证命令`。

### 接口定义

```js
validatePreflight(docsDir, specId): {
  specId: string,
  specPath: string | null,
  tasks: AtomicTaskCard[],
  errors: ValidationError[]
}

parseAtomicTaskCards(content): AtomicTaskCard[]
formatPreflightReport(result): string
```

CLI：

```text
agent-docs preflight <spec-id> [--docs-dir <path>]
```

### 核心逻辑与算法

1. 从 AGENT.md 精确查找指定 spec_id，拒绝未知 spec 或非 todo 状态。
2. 读取 spec frontmatter，要求 `plan_ready: true`。
3. 定位 `## 原子任务卡`，按 `### TASK-NN:` 切分任务卡并解析固定字段。
4. 校验卡片 ID 唯一、所有字段非空、依赖只引用已存在任务或 `无`。
5. 对任务依赖图执行深度优先搜索，发现环则报错。
6. 对执行步骤要求至少两个编号步骤；对完成标准要求可验证描述；验证命令不得为空或仅为占位符。
7. 无错误时输出允许开工，否则 CLI 以状态码 1 退出。

### 错误处理

- AGENT.md/spec 不存在：返回 `SPEC_NOT_FOUND` 或沿用文件错误信息。
- spec 非 todo：返回 `SPEC_NOT_TODO`。
- `plan_ready` 未设为 true：返回 `PLAN_NOT_READY`。
- 缺章节/字段/任务：分别返回结构化错误类型，报告中给出对应 TASK ID。
- 未知依赖或循环依赖：返回 `UNKNOWN_DEPENDENCY` / `CYCLIC_DEPENDENCY`。

### 边界条件

- 支持任务卡声明 `依赖: 无`。
- 任务编号不要求连续，但必须唯一且符合 `TASK-NN`。
- 验证命令可以为多行；纯文档任务可使用明确的人工检查说明，但不得保留模板占位符。
- preflight 只校验指定 spec，不扫描或阻塞其他 todo spec。

## 原子任务卡

> HARD-GATE：所有任务卡完成拆分并通过 `agent-docs preflight SPEC-20260727-01` 后，才能开始 TASK-01。

### TASK-01: 实现原子任务卡解析与开工前校验

- **目标**：为校验器增加单 spec 的计划就绪检查和依赖图验证。
- **输入**：现有 AGENT.md/spec 解析逻辑及本 spec 定义的任务卡格式。
- **输出**：导出的 `parseAtomicTaskCards`、`validatePreflight`、`formatPreflightReport` 函数。
- **涉及文件**：`scripts/validate-specs.js`
- **依赖**：无
- **执行步骤**：
  1. 扩展 frontmatter 布尔值解析并实现任务卡字段解析。
  2. 实现指定 spec 定位、结构校验、依赖引用校验和环检测。
  3. 实现可读的 preflight 报告格式并导出公共函数。
- **完成标准**：有效原子计划返回零错误；缺字段、未知依赖和依赖环均返回稳定错误类型。
- **验证命令**：`node --test tests/validate-specs.test.js`

### TASK-02: 接入 preflight CLI 命令

- **目标**：让用户和 AI 能在编码前执行强制门禁命令。
- **输入**：TASK-01 导出的校验与报告函数。
- **输出**：可指定目标 spec_id 和 docs 目录的 `agent-docs preflight` 命令及帮助文本。
- **涉及文件**：`lib/commands.js`, `bin/agent-docs.js`
- **依赖**：TASK-01
- **执行步骤**：
  1. 在 commands 层解析 spec_id 和 docs-dir 并调用 preflight 校验。
  2. 根据错误数设置 CLI 退出码。
  3. 在 bin 入口注册命令并更新 usage/examples。
- **完成标准**：有效计划退出 0，未知 spec 或无效计划退出 1，帮助文本准确展示命令。
- **验证命令**：`node --test tests/commands.test.js`

### TASK-03: 强化模板与 AI 技能的开工门禁

- **目标**：强制 AI 把 implementation plan 解析成原子任务卡后才进入编码。
- **输入**：本 spec 的卡片结构和 preflight 命令。
- **输出**：更新后的源模板、已初始化模板、skill 工作流说明。
- **涉及文件**：`templates/spec.template.md`, `docs/agent/_templates/spec.template.md`, `skills/docs-management/SKILL.md`
- **依赖**：TASK-02
- **执行步骤**：
  1. 在 spec 模板加入 `plan_ready`、原子化规则及任务卡模板。
  2. 将 skill 的 B 阶段拆为计划解析、任务卡审查、preflight 和按依赖执行。
  3. 明确禁止用“大致实现/完成后统一测试”等复合任务绕过门禁。
- **完成标准**：模板和 skill 均明确规定 preflight 是开始编码前的 HARD-GATE。
- **验证命令**：`node --test tests/validate-specs.test.js`

### TASK-04: 增加回归测试和用户文档

- **目标**：固定门禁行为并向使用者解释正确工作流。
- **输入**：TASK-01 至 TASK-03 的实现。
- **输出**：CLI/解析器测试，以及 README、DESIGN、文档规范更新。
- **涉及文件**：`tests/validate-specs.test.js`, `tests/commands.test.js`, `README.md`, `docs/DESIGN.md`, `templates/README.md.template`, `docs/agent/README.md`
- **依赖**：TASK-01, TASK-02, TASK-03
- **执行步骤**：
  1. 添加有效计划、未 ready、字段缺失、未知依赖、依赖环的单元测试。
  2. 添加 CLI preflight 成功/失败集成测试。
  3. 更新工作流图、命令清单、设计原则与验证项。
- **完成标准**：`npm test` 与 `npm run spec:validate` 全部通过，文档描述与实现一致。
- **验证命令**：`npm test && npm run spec:validate`

## 模块依赖

| 依赖模块 | 调用接口 | 用途 |
|----------|----------|------|
| Node.js fs/path | 文件读取与路径解析 | 定位和解析 AGENT.md/spec |

## 涉及文件清单

| 文件路径 | 操作 | 说明 |
|----------|------|------|
| `scripts/validate-specs.js` | 修改 | 增加任务卡解析和 preflight 校验 |
| `lib/commands.js` | 修改 | 增加 preflight 命令实现 |
| `bin/agent-docs.js` | 修改 | 注册命令与帮助文本 |
| `templates/spec.template.md` | 修改 | 增加原子任务卡结构 |
| `skills/docs-management/SKILL.md` | 修改 | 增加开工前 HARD-GATE |
| `tests/*.test.js` | 修改 | 增加门禁回归测试 |
| `README.md`, `docs/DESIGN.md`, `templates/README.md.template` | 修改 | 更新用户与设计文档 |
| `.agent-docs/`（目标项目生成） | 创建 | 提供初始化后的项目本地可执行运行时 |
| `package.json` | 修改 | 提供本仓库 validate/preflight scripts |

## 测试要求

- [x] 单元测试覆盖解析、字段完整性、依赖存在性和依赖环。
- [x] CLI 集成测试覆盖成功与失败退出码及初始化后本地运行时可用性。
- 覆盖率目标：所有新增逻辑分支至少有一个正向或反向测试。

## 变更记录

| 日期 | spec_id | 变更内容 |
|------|---------|----------|
| 2026-07-27 | SPEC-20260727-01 | 创建 spec 并完成开工前原子任务拆分 |
| 2026-07-27 | SPEC-20260727-01 | 实现原子任务 planning gate、项目本地 CLI 运行时并完成测试 |
