# Agent 文档管理规范

面向 **AI 阅读消费** 的项目开发文档体系。让 coding agent 能低成本理解项目现状、按文档驱动开发，并在每次开发完成后自动维护文档状态。开发者可按日期溯源审核每个功能从规划到落地的全过程。

## 核心理念

- **文档驱动开发**：先有 spec（全量实现规格），AI 按 spec 编码；不是凭空开发。
- **开工前原子规划**：implementation plan 必须拆成 `TASK-NN` 原子任务卡，并通过 preflight。
- **AI 可读性优先**：`AGENT.md` 单一入口 + 渐进式披露 + 固定章节锚点。
- **状态三处一致**：每个 spec 的 `status` 字段、所在目录、`AGENT.md` 索引行，必须始终一致。
- **强制维护**：开发完成须先过 COMPLETION-GATE（禁止假完成），再执行 HARD-GATE 回写文档（见 skill）。

## 目录结构

```
docs/agent/
├── AGENT.md                 # AI 入口索引（全局导航，AI 自动维护）
├── README.md                # 本文件（给人看）
├── _templates/
│   ├── spec.template.md     # 功能全量规格模板
│   └── module.template.md   # 模块逻辑文档模板
├── <YYYY-MM-DD>/            # 按「创建日期」归档
│   ├── todo/                # 待实现
│   ├── done/                # 已实现
│   └── deprecated/          # 已废弃
└── modules/                 # 模块逻辑文档（持续演进，不按日期、不移动）
    └── <module>.md
```

## 命名约定

- **spec_id**：`SPEC-YYYYMMDD-NN`（创建日期 + 当天序号），全局唯一。
- **文件名**：`<spec-id>-<feature-kebab>.md`。
- **日期目录**：= 创建日期。文件**永远不换日期目录**，只在该日期内的 `todo → done / deprecated` 间移动。

## 状态流转

```
新建 → todo/        （创建全量规格，AGENT.md 加一行）
       ↓ 规划完成
    preflight      （plan_ready=true，任务字段完整，依赖存在且无环）
       ↓ 开发 + 测试
    COMPLETION-GATE（逐条验收反查、主链路接线、业务调用方；禁止假完成）
       ↓ 通过后
    done/        （勾选验收标准、移动文件、status=done、completed 填日期）
       ↓ 不再使用
    deprecated/  （填 deprecated_reason，模块文档变更历史标注）
```

## 三类文档

1. **功能 spec**：单个功能的全量实现规格，AI 据此直接编码。
2. **模块逻辑文档**：模块的稳定架构 + 当前公共接口 + 变更历史。
3. **AGENT.md 索引**：全局导航与状态总览，AI 的唯一入口。

## 谁来维护

由 coding agent 通过 `docs-management` skill 自动维护。开发者只需 review。

## 验证工具

```bash
npm run spec:validate
# 开始实现某个 spec 前必须运行
npm run spec:preflight -- SPEC-YYYYMMDD-NN
```

**检查项**：
1. spec `frontmatter.status` 与文件所在目录一致
2. spec 路径与 `AGENT.md` 表中 `path` 一致
3. `AGENT.md` 表中 `status` 与 frontmatter 一致
4. 路径格式符合 `<created-date>/{todo|done|deprecated}/<spec-id>-*.md`

`preflight` 额外检查：

1. 指定 spec 处于 `todo` 且 `plan_ready: true`
2. 存在至少一张 `TASK-NN` 原子任务卡
3. 每张卡具有目标、输入、输出、涉及文件、依赖、执行步骤、完成标准和验证命令
4. TASK ID 唯一、依赖存在且依赖图无环
