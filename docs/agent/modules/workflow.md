---
doc_type: module
module: workflow
title: AI 文档驱动工作流
updated: 2026-07-27
implemented_specs: [SPEC-20260727-01]
---

# AI 文档驱动工作流模块

## 模块职责

- 定义功能 spec 从规划、开工、实现到完成回写的强制门禁。
- 提供 CLI 校验能力，阻止未完成详细规划的 spec 进入编码阶段。

## 公共接口 / 契约

```js
validatePreflight(docsDir, specId): PreflightResult
formatPreflightReport(result): string
```

## API 端点

| 方法 | 路径 | spec_id | 说明 |
|------|------|---------|------|
| - | - | - | 无 HTTP 端点 |

## 关键设计决策

- **结构门禁与语义指引结合**：CLI 校验可确定的字段、依赖和状态，skill 负责要求 AI 做语义层面的原子化判断。
- **单 spec 开工校验**：preflight 必须明确指定 spec_id，避免其他未开工 todo spec 阻塞当前任务。

## 依赖关系

- **依赖**：Node.js 文件系统、spec 模板和 AGENT.md 索引。
- **被依赖**：`agent-docs preflight` CLI、docs-management skill。

## 变更历史

| 日期 | spec_id | 变更摘要 |
|------|---------|----------|
| 2026-07-27 | SPEC-20260727-01 | 创建原子任务规划门禁规格 |
| 2026-07-27 | SPEC-20260727-01 | 增加原子任务 preflight 与项目本地自包含运行时 |
