---
spec_id: SPEC-20260814-01
title: CLI install-cli 将 agent-docs 安装到 PATH
status: done
module: workflow
created: 2026-08-14
completed: 2026-08-14
deprecated_reason: null
related: [SPEC-20260727-01]
plan_ready: true
---

# CLI install-cli 将 agent-docs 安装到 PATH

## 目标 / 背景

用户按 README 做 `npm link` 或仅 clone 后，常出现 `agent-docs: command not found`：npm 全局 prefix（如 `~/.npm-global`）不在 PATH，或 root 会话找不到用户级 bin。需要把「安装 CLI 到常见 PATH 目录」做成正式命令，并在 `init` 时自动执行，避免安装后命令仍不可用。

## 需求规格（验收标准）

- [x] 新增 `agent-docs install-cli`，将 CLI 软链到 `~/.local/bin/agent-docs`（可用 `--bin-dir` 覆盖）。
- [x] 若目标目录不在 PATH，自动把该目录追加写入 `~/.bashrc` / `~/.profile`（可用 `--no-path` 跳过）。
- [x] `init` 默认调用 `install-cli`；可用 `--no-cli` 跳过。
- [x] `package.json` 提供 `install:cli` script；README 安装说明改为以 `install-cli` 为主路径。
- [x] 测试覆盖：自定义 bin-dir 安装、PATH 提示、`--no-cli` 跳过。

## 全量实现设计

### 数据模型 / Schema 变更

无。

### 接口定义

```js
installCli(args): {
  binDir: string,
  linkPath: string,
  cliSource: string,
  pathUpdated: boolean,
  onPath: boolean,
  warnings: string[],
}

// CLI
agent-docs install-cli [--bin-dir <path>] [--no-path] [--force]
agent-docs init ... [--no-cli]
```

### 核心逻辑与算法

1. 解析 CLI 源：`PKG_ROOT/bin/agent-docs.js`，确保可执行。
2. 默认 binDir = `path.join(os.homedir(), '.local', 'bin')`；`--bin-dir` 覆盖。
3. `fs.mkdirSync(binDir, { recursive: true })`；创建/更新指向源文件的 symlink（`--force` 时覆盖已有非同目标链接）。
4. 检查 `process.env.PATH` 是否包含 binDir；若不包含且未 `--no-path`，向 `~/.bashrc` 与 `~/.profile`（存在则写）追加 `export PATH="$HOME/.local/bin:$PATH"`（或实际 binDir 的 `$HOME`-相对形式）。
5. 打印结果：链接路径、是否已在当前 PATH、若未在 PATH 则提示 `hash -r` / 新开 shell。
6. `init` 末尾除非 `--no-cli`，否则调用 `installCli([])`。

### 错误处理

- 源文件不存在：抛错退出码 1。
- 目标路径已存在且为普通文件且未 `--force`：报错并提示。
- 无写权限：捕获并写入 warnings，退出码 1。

### 边界条件

- root 用户：默认仍装到 `/root/.local/bin`；不强制写 `/usr/local/bin`（避免提权假设）；文档说明可用 `--bin-dir /usr/local/bin`。
- Windows：保持 symlink；若失败给出警告（非本机验收重点）。
- 重复安装：已是正确 symlink 则 skip 并成功。

## 原子任务卡

> **开工前 HARD-GATE**：全部卡片完成、自检依赖无误后，将 `plan_ready` 设为 `true`，并运行 `npm run spec:preflight -- SPEC-20260814-01`。

### TASK-01: 实现 installCli 并接入 CLI

- **目标**：提供可把 agent-docs 装进 PATH 目录的 `install-cli` 命令。
- **输入**：现有 `lib/commands.js`、`bin/agent-docs.js`。
- **输出**：导出的 `installCli`；CLI 识别 `install-cli`。
- **涉及文件**：`lib/commands.js`、`bin/agent-docs.js`
- **依赖**：无
- **执行步骤**：
  1. 在 `lib/commands.js` 实现 symlink、PATH 探测与 shell profile 追加逻辑。
  2. 在 `bin/agent-docs.js` 注册命令与帮助文案；`init` 默认调用并支持 `--no-cli`。
- **完成标准**：`node bin/agent-docs.js install-cli --bin-dir` 指向临时目录时创建可用 symlink；`--help` 含 `install-cli`。
- **验证命令**：`node --test tests/commands.test.js`

### TASK-02: 补测试与安装文档

- **目标**：用测试和 README 保证安装路径可复现、可验证。
- **输入**：TASK-01 的 `installCli`。
- **输出**：commands 测试用例；README / DESIGN / package.json `install:cli`。
- **涉及文件**：`tests/commands.test.js`、`package.json`、`README.md`、`docs/DESIGN.md`
- **依赖**：TASK-01
- **执行步骤**：
  1. 添加自定义 bin-dir 与 `--no-cli` 测试。
  2. 更新 README 安装章节与 DESIGN；增加 `npm run install:cli`。
- **完成标准**：相关测试通过；README 以 `install-cli` 为推荐安装步骤。
- **验证命令**：`npm test`

## 模块依赖

| 依赖模块 | 调用接口 | 用途 |
|----------|----------|------|
| - | - | 无外部依赖 |

## 涉及文件清单

| 文件路径 | 操作 | 说明 |
|----------|------|------|
| `lib/commands.js` | 修改 | 实现 installCli；init 调用 |
| `bin/agent-docs.js` | 修改 | 注册 install-cli |
| `tests/commands.test.js` | 修改 | 覆盖安装逻辑 |
| `package.json` | 修改 | install:cli script |
| `README.md` | 修改 | 安装说明 |
| `docs/DESIGN.md` | 修改 | 记录 install 行为 |

## 测试要求

- [x] install-cli 在自定义 bin-dir 创建指向真实 CLI 的 symlink
- [x] init --no-cli 不创建用户级 symlink（用自定义 HOME/bin-dir 隔离）
- 覆盖率目标：覆盖成功路径与 skip/force

## 变更记录

| 日期 | spec_id | 变更内容 |
|------|---------|----------|
| 2026-08-14 | SPEC-20260814-01 | 创建 spec |
| 2026-08-14 | SPEC-20260814-01 | 实现完成 |
