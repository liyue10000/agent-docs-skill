---
doc_type: module
module: workflow
title: AI 文档驱动工作流
updated: 2026-08-14
implemented_specs: [SPEC-20260727-01, SPEC-20260814-01, SPEC-20260814-02]
---

# AI 文档驱动工作流模块

## 模块职责

- 定义功能 spec 从规划、开工、实现到完成回写的强制门禁。
- 提供 CLI 校验能力，阻止未完成详细规划的 spec 进入编码阶段。
- 提供 `install-cli`，把 `agent-docs` 安装到用户 PATH，避免 npm prefix 不在 PATH 时命令不可用。
- 提供 `ingest`，将 DelveMind 原子包按 detailed_spec 转为 SPEC 条目并索引到 AGENT Inbox。

## 公共接口 / 契约

```js
validatePreflight(docsDir, specId): PreflightResult
formatPreflightReport(result): string
installCli(args, options): InstallCliResult
ingestDelveMind(inputPath, options): IngestResult
formatIngestReport(result): string
```

## API 端点

| 方法 | 路径 | spec_id | 说明 |
|------|------|---------|------|
| - | - | - | 无 HTTP 端点 |

## 关键设计决策

- **结构门禁与语义指引结合**：CLI 校验可确定的字段、依赖和状态，skill 负责要求 AI 做语义层面的原子化判断。
- **单 spec 开工校验**：preflight 必须明确指定 spec_id，避免其他未开工 todo spec 阻塞当前任务。
- **PATH 安装优先于 npm link**：`install-cli` 默认写入 `~/.local/bin`，并在缺失时修补 shell profile；`npm link` 到自定义 prefix 不再作为推荐主路径。

## 依赖关系

- **依赖**：Node.js 文件系统、spec 模板和 AGENT.md 索引。
- **被依赖**：`agent-docs preflight` / `install-cli` / `ingest` CLI、docs-management skill。

## 变更历史

| 日期 | spec_id | 变更摘要 |
|------|---------|----------|
| 2026-07-27 | SPEC-20260727-01 | 创建原子任务规划门禁规格 |
| 2026-07-27 | SPEC-20260727-01 | 增加原子任务 preflight 与项目本地自包含运行时 |
| 2026-08-14 | SPEC-20260814-01 | 增加 install-cli，默认把命令装进 ~/.local/bin |
| 2026-08-14 | SPEC-20260814-02 | 增加 DelveMind ingest 与 AGENT Inbox 表 |
