# DelveMind 文档包 → docs/agent 架构规范（已废弃，仅溯源）

> **2026-10-14 起废弃。** 本文的 taskcards 索引桩、`agent-docs` CLI、`sync-supplements`、
> `tc_totals`、`impacts_tc` 都不再使用。现行流程见 [../SKILL.md](../SKILL.md)；
> 现行命令是 `ncode docs validate|preflight`。只在追溯 `deprecated/taskcards/` 或 inbox 原文时读本文。

> **开发主文档 = Task Card 原文（inbox）**  
> **状态追踪 = taskcards 索引桩**  
> **模糊参照 = refs 指针**  
> **手写功能 = 日期目录 SPEC**

## 1. 四层目录架构

```text
docs/agent/
├── AGENT.md                         # 统一入口（任务卡总览 + 功能规格 + Inbox）
│
├── inbox/<pack_id>/                 # L1 原包归档（只读，开发读 Task Card 原文）
│   ├── manifest.json
│   └── tree/
│       ├── Detail Spec - *.md           → 参照物（refs 索引）
│       ├── Implementation Plan - */     → 参照物（refs 索引）
│       └── Task Card - *.md             → 开发主文档 ★
│
├── taskcards/<pack_id>/             # L2 任务卡索引桩（三态目录 = 状态真相）
│   ├── todo/                        # 待开发（ingest 默认落点）
│   │   └── TC-YYYYMMDD-NN-*.md
│   ├── done/                        # 已完成（Closeout 验收通过）
│   │   └── TC-YYYYMMDD-NN-*.md
│   └── deprecated/                  # 已废弃（填 deprecated_reason）
│       └── TC-YYYYMMDD-NN-*.md
│
├── refs/<pack_id>/                  # L3 参照物索引（Detail Spec / Plan 指针）
│   ├── REF-detail-*.md
│   └── REF-plan-*.md
│
├── supplements/<pack_id>/           # L3.5 开放问题补充（用户确认后的项目决策）
│   └── SUP-YYYYMMDD-NN-*.md
│
└── <YYYY-MM-DD>/                    # L4 手写功能 SPEC（非 DelveMind）
    └── {todo,done,deprecated}/
        └── SPEC-*.md
```

## 2. AGENT.md 表结构

### 2.1 frontmatter

```yaml
totals: { todo, done, deprecated }      # 手写功能 SPEC 计数
tc_totals: { todo, done, deprecated }   # Task Card 计数
oq_totals: { open, resolved, deferred, waived }  # 开放问题补充计数
inbox: { packs: N }
```

### 2.2 任务卡总览（DelveMind 开发入口）

| 列 | 含义 |
|----|------|
| `tc_id` | `TC-YYYYMMDD-NN` |
| `task_card_path` | **开发主文档**路径（inbox 内 Task Card 原文） |
| `index_path` | 状态索引桩路径，**必须**在 `taskcards/<pack_id>/{todo|done|deprecated}/` 下 |
| `status` | `todo` \| `done` \| `deprecated`，与目录、frontmatter 三处一致 |
| `related` | 在索引 frontmatter 中，链式顺序 |

### 2.3 功能规格总览

仅手写功能 SPEC，**不含** DelveMind 摄入项。

### 2.4 来源包（Inbox）

| pack_id | title | imported | task_cards | refs | path |

### 2.5 开放问题总览（supplements 入口）

| 列 | 含义 |
|----|------|
| `sup_id` | `SUP-YYYYMMDD-NN` |
| `decision_ids` | DelveMind 原文中的开放决策 ID（如 `BLK-MO-TAX-02`） |
| `问题摘要` | 一句话 |
| `status` | `open` \| `resolved` \| `deferred` \| `waived` |
| `pack_id` | 所属 DelveMind 包 |
| `decided` | 用户确认日期 |
| `supplement_path` | `supplements/<pack_id>/SUP-*.md` |
| `impacts_tc` | 受影响的 `tc_id` 列表 |

`status: open` 时，相关 TC **禁止开工**，须先完成 §4.5 澄清闭环。

## 3. Task Card 状态管控（三态）

### 3.1 状态定义

| status | 目录 | 含义 | 能否 preflight / 开发 |
|--------|------|------|----------------------|
| `todo` | `taskcards/<pack>/todo/` | 待开发 | ✅ 可以 |
| `done` | `taskcards/<pack>/done/` | Closeout 验收通过、主链路已落地 | ❌ 禁止再开发 |
| `deprecated` | `taskcards/<pack>/deprecated/` | 废弃，不再执行 | ❌ 禁止开发 |

### 3.2 三处一致（HARD-GATE）

每张 Task Card 索引桩必须同时满足：

```text
frontmatter.status  ==  AGENT 任务卡总览.status  ==  index_path 所在子目录名
```

路径格式（强制）：

```text
taskcards/<pack_id>/<status>/TC-YYYYMMDD-NN-<slug>.md
```

`validate` 会校验上述三处；`tc_totals` 按三态分别计数。

### 3.3 索引桩 frontmatter（按状态）

```yaml
tc_id: TC-20260814-06
status: todo              # todo | done | deprecated
pack_id: DM-20260813-...
created: 2026-08-14       # 创建日期，永不改
completed: null           # done 时填完成日期；todo/deprecated 为 null
deprecated_reason: null   # status=deprecated 时必填原因
plan_ready: false         # 仅 todo 可 true；done/deprecated 应为 false
```

### 3.4 状态流转

```text
ingest
  ↓
todo/          ← 默认：待开发队列
  ↓ COMPLETION-GATE（TC Closeout 逐条验收 + 主链路接线）
done/          ← completed 填日期；Closeout 追踪全勾选
  ↓ 任务取消 / 被替代 / 范围剔除 / 包级废弃
deprecated/    ← deprecated_reason 必填；变更记录注明原因
```

**禁止**：在 `todo/` 直接标 done 不改目录；禁止跳过 `done` 直接从 `todo` 到 `deprecated`（应先评估是否从未开工——若从未开发可直接 deprecated 并注明「未实施废弃」）。

### 3.5 完成闭环（todo → done）

- [ ] C0：以 **Task Card Closeout** 为准逐条验收（非索引桩摘要）
- [ ] 勾选索引桩「Closeout 追踪」全部项
- [ ] 索引桩 `taskcards/<pack>/todo/` → `taskcards/<pack>/done/`
- [ ] frontmatter：`status: done`，`completed: <今天>`，`plan_ready: false`
- [ ] AGENT 任务卡总览：`status` → `done`，`completed` → 今天，`index_path` → done 路径
- [ ] `tc_totals`：`todo` -1，`done` +1
- [ ] `agent-docs validate`

### 3.6 废弃闭环（todo|done → deprecated）

- [ ] 填写 `deprecated_reason`（例：范围剔除、被 TC-xxx 替代、DelveMind 包重导）
- [ ] 索引桩移至 `taskcards/<pack>/deprecated/`
- [ ] frontmatter：`status: deprecated`，`plan_ready: false`
- [ ] AGENT 表与 `tc_totals` 同步（原状态 -1，`deprecated` +1）
- [ ] 变更记录追加废弃原因
- [ ] `validate`

### 3.7 包级进度

```text
待开发 = tc_totals.todo
已完成 = tc_totals.done
已废弃 = tc_totals.deprecated
包内合计 = Inbox.task_cards（应等于三态之和）
```

## 4. 初始化流程（ingest）

```bash
agent-docs ingest <delvemind.zip|dir> [--module imported] [--force]
```

产出：

| 层级 | 动作 |
|------|------|
| L1 | 解压/复制到 `inbox/<pack_id>/` |
| L3 | 为每个 `detailed_spec` / `implementation_plan` 创建 `refs/<pack_id>/REF-*.md` |
| L2 | 为每个 `task_card` 创建 `taskcards/<pack_id>/todo/TC-*.md`；并创建 `done/`、`deprecated/` 空目录 |
| L3.5 | 创建 `supplements/<pack_id>/` 空目录（ingest 不自动填内容） |
| AGENT | 写入任务卡总览行 + Inbox 行；**不**写入功能规格总览 |

`--force`：删除该 pack 的 inbox/taskcards/refs/supplements 及 AGENT 中相关行后重建。

## 4.5 开放问题澄清（ingest 后强制）

DelveMind 产物常含**未决合规项、开放决策、Blocked 挂起条件**（如 `BLK-MO-TAX-02`、`open-cond-erp-bank-fallback`）。这些不是 bug，而是需要**本项目负责人拍板**的输入缺口。

用户要求「初始化 DelveMind 文档」时，Agent 在 `ingest` + `validate` 通过后**必须**执行本流程，再进入 §5 开发。

### 4.5.1 搜集（不 glob 全 inbox）

```text
AGENT 任务卡总览
  → 逐张读 task_card_path 全文
  → 提取：开放决策表 / Open Decision / 未决 / unresolved / Closeout 未解决问题
refs 指针
  → 读 pack 级 Detail Spec、Implementation Plan 的开放决策章节
去重
  → 按 decision_id 合并；汇总 impacts_tc
```

常见信号词：

| 类型 | 信号 |
|------|------|
| 开放决策表 | `开放决策ID`、`Open Decision` |
| 挂起状态 | `Blocked`、`未决`、`unresolved`、`待补证` |
| 关闭条件 | `No-Go`、`未冻结`、`关闭证据` |
| 决策 ID | `BLK-*`、`open-cond-*` |

### 4.5.2 逐条向用户确认

**一次只问一个问题。** 每个问题呈现：

1. `decision_id`（若有）与问题摘要  
2. 原文出处（路径 + 章节）  
3. 原文规定的默认处置（如维持 Blocked）  
4. 可选方案：维持 Blocked / 补充契约解冻 / 缩小范围 / 废弃 TC / deferred / waived  

**禁止**编造官方 API 字段、税务参数或合规证据。

### 4.5.3 写入 supplements

模板：`_templates/supplement.template.md`

```text
supplements/<pack_id>/SUP-YYYYMMDD-NN-<slug>.md
  ├── frontmatter（status、decision_ids、user_decision、impacts_tc）
  ├── 原文摘录
  ├── 用户决策（确认后填写）
  └── 关联 Task Card
```

同步：

- AGENT「开放问题总览」新增/更新行  
- `oq_totals` 计数  
- **`agent-docs sync-supplements [sup-id]`** → 回写所有 `impacts_tc` 任务卡索引的「开放问题补充（已确认）」表  
- `agent-docs validate` 校验三处一致（AGENT / SUP / TC 索引）

### 4.5.4 回写 Task Card 索引（HARD-GATE）

开放问题状态变更后，**禁止**只更新 supplements 或 AGENT 而不同步 Task Card。

```bash
agent-docs sync-supplements              # 全量回写
agent-docs sync-supplements SUP-xxx      # 单条回写
agent-docs validate                      # 必须通过
```

每个受影响 TC 索引桩必须包含：

```markdown
## 开放问题补充（已确认）

| sup_id | status | supplement_path | 对本 TC 的执行结论 |
```

`validate` 报错 `SUP_TC_SYNC_MISSING` 即表示未回写。

### 4.5.5 状态语义

| status | 含义 | 开发影响 |
|--------|------|----------|
| `open` | 待用户确认 | 相关 TC 禁止开工 |
| `resolved` | 已有可执行结论 | 按 SUP 文档实施 |
| `deferred` | 明确延期，维持 Blocked 或跳过 | 按 SUP 中延期策略 |
| `waived` | 用户豁免/缩小范围 | 按 SUP 中豁免边界 |

### 4.5.6 与 refs 的优先级

```text
Task Card 原文（强制读）
  → supplements（用户已确认的结论，优先于模糊 refs）
  → refs → inbox Detail Spec/Plan 相关节（仅 TC 仍模糊时）
```

## 5. 开发流程

```text
AGENT.md 任务卡总览
    → 检查开放问题总览（impacts_tc 含本卡则先读 SUP）
    → 取 task_card_path
    → 全文读 Task Card（五段 + Closeout）        ← 强制
    → 依据 TC 填写 index 的「架构落点」表
    → plan_ready: true → preflight TC-xxx
    → 按 TC 实施步骤编码
    → 以 TC Closeout 验收
    → 移 index：todo/ → done/，更新 AGENT tc_totals
```

### 5.1 何时读 refs

| 触发 | 读取 |
|------|------|
| TC 接口/字段不清 | `ref_detail_spec` → inbox Detail Spec 相关节 |
| TC 依赖/顺序不清 | `ref_plan` → inbox Plan 相关节 |
| 本仓库落点不清 | `modules/<module>.md` |

## 6. 索引桩 vs 原文

| | 索引桩 `taskcards/.../TC-*.md` | 原文 `inbox/.../Task Card - *.md` |
|--|-------------------------------|----------------------------------|
| 用途 | 状态、架构落点、Closeout 勾选追踪 | **开发设计依据** |
| 大小 | 轻量（~50 行） | 完整（可能数百行） |
| 是否复制 TC 正文 | **否** | 是（原包归档） |

## 7. 与手写 SPEC 的关系

| | DelveMind Task Card | 手写 SPEC |
|--|---------------------|-----------|
| 开发主文档 | inbox Task Card 原文 | SPEC 文件本身 |
| 状态追踪 | taskcards 索引桩 | SPEC 文件 |
| AGENT 表 | 任务卡总览 | 功能规格总览 |
| preflight | `TC-xxx`（架构落点已填） | `SPEC-xxx`（TASK-NN 完整） |

## 8. 反模式

❌ 在功能规格总览中为 DelveMind 创建 SPEC 行  
❌ 索引桩复制 Task Card 全文（应只指针 + 本地化字段）  
❌ 开发读索引桩不读 Task Card 原文  
❌ 开工前通读所有 Detail Spec  
❌ glob 扫描 inbox/taskcards/refs  

❌ ingest 后跳过开放问题确认直接开发  
❌ 批量假设开放问题答案或编造官方契约  

❌ 只改 frontmatter.status 不移动 todo/done/deprecated 目录  
❌ done 卡继续 preflight 或开发  
❌ deprecated 未填 `deprecated_reason`  

## 9. CLI

```bash
agent-docs ingest <zip|dir> [--module] [--force]
agent-docs validate
agent-docs preflight TC-20260814-01    # Task Card
agent-docs preflight SPEC-20260605-01  # 手写功能
```
