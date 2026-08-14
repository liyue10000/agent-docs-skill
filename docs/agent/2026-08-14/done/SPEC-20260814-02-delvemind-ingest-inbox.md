---
spec_id: SPEC-20260814-02
title: DelveMind 原子包摄入与 AGENT Inbox
status: done
module: workflow
created: 2026-08-14
completed: 2026-08-14
deprecated_reason: null
related: [SPEC-20260814-01]
plan_ready: true
---

# DelveMind 原子包摄入与 AGENT Inbox

## 需求规格（验收标准）

- [x] `agent-docs ingest` 支持 zip/目录，按 detailed_spec 生成 SPEC 条目
- [x] AGENT.md 含 Inbox 表与 frontmatter inbox 计数
- [x] 幂等 skip 与 `--force` 覆盖
- [x] 测试与文档同步

## 原子任务卡

### TASK-01: 实现 ingest-delvemind 核心

- **目标**：解析 manifest 并生成 SPEC 条目与 inbox 归档。
- **输入**：DelveMind zip 样本结构。
- **输出**：`lib/ingest-delvemind.js`。
- **涉及文件**：`lib/ingest-delvemind.js`
- **依赖**：无
- **执行步骤**：
  1. 实现 zip 解码与 inbox 落盘。
  2. 实现 detailed_spec 到 SPEC 映射与 AGENT 更新。
- **完成标准**：样本 zip 可摄入 3 条 SPEC 条目。
- **验证命令**：`node --test tests/ingest-delvemind.test.js`

### TASK-02: CLI、模板、测试与文档

- **目标**：接入 CLI 并更新 AGENT 模板与 skill。
- **输入**：TASK-01 模块。
- **输出**：commands、bin、模板、测试、README。
- **涉及文件**：`lib/commands.js`、`bin/agent-docs.js`、`templates/AGENT.md.template`
- **依赖**：TASK-01
- **执行步骤**：
  1. 注册 ingest 命令。
  2. 补测试与文档。
- **完成标准**：相关测试通过；README 以 ingest 为推荐摄入步骤。
- **验证命令**：`npm test`

## 变更记录

| 日期 | spec_id | 变更内容 |
|------|---------|----------|
| 2026-08-14 | SPEC-20260814-02 | 创建 spec |
| 2026-08-14 | SPEC-20260814-02 | 实现完成 |
