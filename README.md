# Agent Docs Skill

面向 Claude Code、Cursor、Codex 等 coding agent 的文档驱动开发工具包。

它解决一个常见问题：AI 会写代码，却很容易在多轮开发后忘记项目为什么这样设计、功能做到哪里，以及代码变更后哪些文档需要同步。Agent Docs Skill 用一套轻量、机器可读的文档结构，把“先读规格、按规格实现、完成后回写文档”变成 coding agent 必须执行的工作流。

项目包含可复用的 `docs-management` skill、文档模板、初始化 CLI 和一致性校验器。无运行时依赖，可整体迁移到任意项目使用。

## 核心能力

- **单一入口**：通过 `docs/agent/AGENT.md` 快速掌握模块、功能和当前状态，避免 AI 扫描整棵文档目录。
- **文档驱动开发**：开发前必须定位或创建完整实现 spec，明确接口、核心逻辑、边界条件、涉及文件和测试要求。
- **原子任务规划门禁**：AI 必须把 implementation plan 拆成结构化任务卡，并通过 `preflight` 后才能开始编码。
- **模块当前真相**：`modules/<module>.md` 持续记录模块职责、公共接口、关键决策和依赖关系。
- **COMPLETION-GATE**：勾选验收 / 移入 `done/` 前须确认主链路接线与业务调用方，禁止假完成。
- **HARD-GATE 回写**：通过完工判定后，必须同步 spec 状态、文件路径、索引和模块文档，才能宣布任务完成。
- **三处一致性校验**：自动检查 spec frontmatter、`todo/done/deprecated` 目录和 `AGENT.md` 索引是否一致。
- **多 Agent 支持**：可安装到 Claude Code、Cursor、Codex 或任意自定义 skill 目录。

## 工作方式

```text
开始任务
   ↓
读取 AGENT.md，定位相关 module/spec
   ↓
已有 spec → 按 spec 实现
没有 spec → 创建完整 spec 后实现
   ↓
把 implementation plan 拆为 TASK-NN 原子任务卡
   ↓
npm run spec:preflight -- <spec-id>（失败则禁止开工）
   ↓
按任务依赖顺序逐卡实现、逐卡验证
   ↓
运行测试
   ↓
COMPLETION-GATE：逐条验收反查 + 确认主链路/业务调用方（禁止假完成）
   ↓
HARD-GATE：更新 spec → 移动状态目录 → 更新索引和模块文档
   ↓
npm run spec:validate
```

每个功能 spec 的状态必须同时满足：

```text
frontmatter.status = 文件所在状态目录 = AGENT.md 中的 status
```

## 安装

推荐用 `install-cli` 把命令装进 `~/.local/bin`（多数 Linux / macOS 默认在 PATH 中）。这比单独 `npm link` 更可靠：自定义 npm prefix（如 `~/.npm-global`）经常不在 PATH，会导致 `agent-docs: command not found`。

```bash
git clone https://github.com/liyue10000/agent-docs-skill.git
cd agent-docs-skill
npm run install:cli
# 等价：node bin/agent-docs.js install-cli

# 若提示 PATH 已写入 shell 配置，请新开终端，或执行：hash -r
agent-docs --help
```

需要装到系统目录（例如 root 会话）时：

```bash
node bin/agent-docs.js install-cli --bin-dir /usr/local/bin --force
```

也可以在不全局安装的情况下运行：

```bash
npx github:liyue10000/agent-docs-skill --help
node /path/to/agent-docs-skill/bin/agent-docs.js validate
```

> 如果后续发布到 npm，可直接使用 `npm install --global agent-docs` 或 `npx agent-docs`；安装后仍建议再跑一次 `agent-docs install-cli`，确保命令落在真实 PATH 目录。

## 快速开始

### Claude Code

```bash
# 创建 docs/agent/ 并安装到 .claude/skills/docs-management
agent-docs init /path/to/your-project
```

### Cursor

```bash
# 创建文档结构并安装到 .cursor/skills/docs-management
agent-docs init /path/to/your-project --cursor

# 也可以只安装 skill
agent-docs install-skill --cursor --target /path/to/your-project
```

### Codex 或其他 Agent

```bash
agent-docs init /path/to/your-project \
  --skill-dir /path/to/your-project/.codex/skills/docs-management
```

初始化后进入目标项目并运行：

```bash
cd /path/to/your-project
npm run spec:validate
```

## CLI

| 命令 | 说明 |
|------|------|
| `agent-docs install-cli [--bin-dir]` | 将 `agent-docs` 软链到 `~/.local/bin`（或指定目录），并确保 PATH |
| `agent-docs init [dir]` | 创建 `docs/agent/`、模板、项目本地运行时，并默认执行 `install-cli` |
| `agent-docs init [dir] --cursor` | 初始化文档并安装 Cursor skill |
| `agent-docs init [dir] --no-cli` | 初始化文档但不安装全局/用户 PATH 命令 |
| `agent-docs init [dir] --skill-dir <path>` | 初始化文档并把 skill 安装到指定目录 |
| `agent-docs validate [--docs-dir <path>]` | 校验 frontmatter、文件路径和索引状态的一致性 |
| `agent-docs preflight <spec-id> [--docs-dir <path>]` | 校验原子任务卡和依赖图，作为编码前门禁 |
| `agent-docs ingest <zip-or-dir> [--docs-dir] [--module] [--force]` | 摄入 DelveMind 原子包 → SPEC todo + inbox |
| `agent-docs install-skill [--cursor] [--target <dir>]` | 只安装 skill，不创建文档结构 |
| `agent-docs install-skill --skill-dir <path>` | 把完整 skill 安装到指定目录 |

`init` 会把可执行运行时复制到目标项目的 `.agent-docs/`，创建 `spec:validate`、`spec:preflight` npm scripts，并默认调用 `install-cli`，让 `agent-docs` 命令在新开 shell 后可用。首次通过 `npx` 初始化后，即使没有全局 npm link，项目内门禁与用户 PATH 命令仍可执行。

环境变量 `AGENT_DOCS_DIR` 可覆盖默认文档目录 `docs/agent`。

## 初始化后的目录

```text
docs/agent/
├── AGENT.md                       # AI 唯一入口：状态表 + Inbox 表
├── README.md                      # 文档规范
├── inbox/                         # DelveMind 等外部原子包归档（只经 Inbox 表索引）
├── _templates/
│   ├── spec.template.md           # 功能完整实现规格模板
│   └── module.template.md         # 模块当前真相模板
├── <YYYY-MM-DD>/                  # 按创建日期归档
│   ├── todo/
│   ├── done/
│   └── deprecated/
└── modules/
    └── <module>.md

.agent-docs/                      # 项目本地 CLI 运行时，保证无全局安装时仍可用
```

日期目录始终表示 spec 的创建日期。功能状态变化时，只在同一日期目录的 `todo`、`done`、`deprecated` 之间移动。

### 摄入 DelveMind 原子包

```bash
agent-docs ingest path/to/delvemind-pack.zip
# 或已解压目录
agent-docs ingest path/to/extracted/ --module imported
```

每个 `detailed_spec` 生成一条 `todo` SPEC（含从 Task Card 映射的 `TASK-NN`），原始包落入 `inbox/<pack_id>/`。`plan_ready` 默认为 `false`，需核对后 preflight。

## 接入 Agent 规则

在目标项目的 `CLAUDE.md`、`AGENTS.md` 或 Cursor Rules 中加入：

```markdown
## 文档驱动开发（必读）

任何开发会话开始时，必须先调用 `docs-management` skill：

1. 读取 `docs/agent/AGENT.md` 掌握项目现状。
2. 开发前定位或创建完整 spec，并按 spec 实现。
3. 把 implementation plan 拆成原子任务卡，运行 `npm run spec:preflight -- <spec-id>`；通过前禁止编码。
4. 按卡片依赖顺序逐卡实现、逐卡验证。
5. 测试通过后先做 COMPLETION-GATE（逐条验收、主链路接线），再执行 HARD-GATE 更新 spec、索引和模块文档。
6. 运行 `npm run spec:validate`，确认文档状态一致后再宣布完成。
```

详细工作流见 [docs-management Skill](skills/docs-management/SKILL.md)，设计原则见 [Design](docs/DESIGN.md)。

## 项目结构

```text
agent-docs-skill/
├── bin/agent-docs.js
├── lib/commands.js
├── scripts/validate-specs.js
├── skills/docs-management/
│   ├── SKILL.md
│   └── agents/openai.yaml
├── templates/
├── docs/DESIGN.md
└── tests/
```

## 开发与验证

要求 Node.js 18 或更高版本。

```bash
npm test
npm pack --dry-run
```

当前测试覆盖文档三处一致性、原子任务卡解析、计划就绪状态、未知/循环依赖、CLI 门禁、DelveMind ingest、模板结构、目标项目初始化和自定义 skill 安装。

## License

[MIT](LICENSE)
