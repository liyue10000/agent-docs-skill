---
sup_id: SUP-YYYYMMDD-NN
status: open                    # open | resolved | deferred | waived
pack_id: <DM-pack-id>
decision_ids: []                # DelveMind 原文中的开放决策 ID，如 BLK-MO-TAX-02
question: <开放问题一句话摘要>
user_decision: null             # 用户确认后的可执行结论（禁止编造未提供的细节）
decided: null                   # 确认日期 YYYY-MM-DD
source_paths: []                # inbox/refs 中的出处路径（相对 docs/agent/）
impacts_tc: []                  # 历史 schema（taskcard 已废弃）：受影响的 tc_id 列表，新条目留空
---

# <开放问题标题>

## 原文摘录

> 从 DelveMind 原文摘取，保留 decision_id 与关键约束。

| 字段 | 内容 |
|------|------|
| decision_id | |
| 业务语义 | |
| 文档出处 | `docs/agent/{source_path}` |
| 原文 No-Go / Blocked 规则 | |

## 向用户确认的问题

1. 本问题在当前项目如何处理？（冻结 Blocked / 补充契约后解冻 / 缩小范围 / 废弃相关功能项 / 其他）
2. 是否有本项目特有的输入、责任人或截止日期？
3. 确认后的可执行结论是什么？（须可写入代码或配置，不得虚构官方字段值）

## 用户决策（确认后填写）

| 项 | 内容 |
|----|------|
| 处置方式 | |
| 可执行结论 | |
| 责任人 | |
| 截止日期 | |
| 对开发的影响 | |

## 关联登记（历史 taskcard schema）

> taskcard 已废弃，本表仅当决策确需挂到历史 TC 留档时填写；常规情况填「—」并改为在 day SPEC 验收标准中体现。

| tc_id | 影响说明 |
|-------|----------|
| — | — |

## 变更记录

| 日期 | sup_id | 变更内容 |
|------|--------|----------|
| YYYY-MM-DD | SUP-YYYYMMDD-NN | 创建；待用户确认 |
