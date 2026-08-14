---
doc_type: agent_index
updated: 2026-08-14
totals: { todo: 0, done: 3, deprecated: 0 }
inbox: { packs: 0 }
---

# Agent 文档索引

> **AI 工作流**：先读本文件定位 → 再按 `path` 精确读取单个 spec / module，**禁止全树扫描**。
> **外部摄入**：`agent-docs ingest <delvemind.zip>` → 读 Inbox 表与状态总览，**禁止扫描 inbox/**。
> 维护规则见 `docs-management` skill 与 `README.md`。

## 状态总览（机器可读表）

> 每个功能 spec 一行。`status` 必须与文件实际所在目录、文件 frontmatter 三者一致。

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260727-01 | 开工前原子任务规划门禁 | done | workflow | 2026-07-27 | 2026-07-27 | 2026-07-27/done/SPEC-20260727-01-atomic-task-planning-gate.md |
| SPEC-20260814-01 | CLI install-cli 将 agent-docs 安装到 PATH | done | workflow | 2026-08-14 | 2026-08-14 | 2026-08-14/done/SPEC-20260814-01-install-cli-path.md |
| SPEC-20260814-02 | DelveMind 原子包摄入与 AGENT Inbox | done | workflow | 2026-08-14 | 2026-08-14 | 2026-08-14/done/SPEC-20260814-02-delvemind-ingest-inbox.md |

## 来源包（Inbox）

> DelveMind 等外部原子包索引。AI 只读本表，**禁止扫描 inbox/** 目录树。

| pack_id | title | imported | specs | path |
|---------|-------|----------|-------|------|

## 模块文档清单

> 模块逻辑文档是各模块「当前真相」。AI 理解某模块时只读对应一份。

| module | 职责一句话 | path |
|--------|-----------|------|
| workflow | 约束 AI 从实现规格到执行、验证和文档回写的完整工作流 | modules/workflow.md |

## 日期归档

> 按「创建日期」归档。文件永不换日期目录，只在该日期内 todo → done / deprecated 间移动。
