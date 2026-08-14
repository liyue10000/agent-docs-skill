'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const PACKAGE_ROOT = path.join(__dirname, '..');
const CLI = path.join(PACKAGE_ROOT, 'bin', 'agent-docs.js');
const FIXTURE_ROOT = path.join(os.tmpdir(), `agent-docs-cli-test-${process.pid}`);

function runCli(args, cwd = PACKAGE_ROOT) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

describe('agent-docs CLI', () => {
  beforeEach(() => {
    fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
    fs.mkdirSync(FIXTURE_ROOT, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
  });

  it('initializes a self-contained target project', () => {
    const target = path.join(FIXTURE_ROOT, 'consumer');
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, 'package.json'), '{"name":"consumer"}\n', 'utf8');
    const result = runCli(['init', target, '--no-cli']);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(target, 'docs/agent/AGENT.md')));
    assert.ok(fs.existsSync(path.join(target, 'docs/agent/_templates/spec.template.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude/skills/docs-management/SKILL.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude/skills/docs-management/agents/openai.yaml')));
    assert.ok(fs.existsSync(path.join(target, '.agent-docs/bin/agent-docs.js')));
    assert.ok(fs.existsSync(path.join(target, '.agent-docs/scripts/validate-specs.js')));

    const validation = runCli(['validate'], target);
    assert.equal(validation.status, 0, validation.stderr);

    const packageJson = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
    assert.equal(
      packageJson.scripts['spec:validate'],
      'node .agent-docs/bin/agent-docs.js validate',
    );
    const localRuntimeValidation = spawnSync('npm', ['run', 'spec:validate'], {
      cwd: target,
      encoding: 'utf8',
    });
    assert.equal(
      localRuntimeValidation.status,
      0,
      localRuntimeValidation.stderr || localRuntimeValidation.stdout,
    );

    const localCli = path.join(target, '.agent-docs/bin/agent-docs.js');
    const repeatedInit = spawnSync(process.execPath, [localCli, 'init', target, '--no-cli'], {
      cwd: target,
      encoding: 'utf8',
    });
    assert.equal(repeatedInit.status, 0, repeatedInit.stderr || repeatedInit.stdout);
    assert.match(repeatedInit.stdout, /runtime already active/);
  });

  it('install-cli symlinks agent-docs into a custom bin dir', () => {
    const binDir = path.join(FIXTURE_ROOT, 'bin');
    const result = runCli(['install-cli', '--bin-dir', binDir, '--no-path']);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    const linkPath = path.join(binDir, 'agent-docs');
    assert.ok(fs.lstatSync(linkPath).isSymbolicLink());
    assert.equal(
      path.resolve(path.dirname(linkPath), fs.readlinkSync(linkPath)),
      path.resolve(CLI),
    );

    const help = spawnSync(linkPath, ['--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /install-cli/);
  });

  it('init --no-cli skips user PATH symlink installation', () => {
    const target = path.join(FIXTURE_ROOT, 'no-cli-project');
    const binDir = path.join(FIXTURE_ROOT, 'should-not-exist-bin');
    fs.mkdirSync(target, { recursive: true });
    const result = runCli(['init', target, '--no-cli', '--bin-dir', binDir]);

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(fs.existsSync(path.join(binDir, 'agent-docs')), false);
    assert.doesNotMatch(result.stdout, /Installed CLI/);
  });

  it('installs the full skill into a custom destination', () => {
    const skillDir = path.join(FIXTURE_ROOT, '.codex/skills/docs-management');
    const result = runCli(['install-skill', '--skill-dir', skillDir]);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(skillDir, 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(skillDir, 'agents/openai.yaml')));
  });

  it('passes preflight only for a ready atomic plan', () => {
    const target = path.join(FIXTURE_ROOT, 'consumer');
    const initResult = runCli(['init', target, '--no-cli']);
    assert.equal(initResult.status, 0, initResult.stderr);

    const docsDir = path.join(target, 'docs/agent');
    fs.writeFileSync(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-07-27
totals: { todo: 1, done: 0, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260727-01 | 计划门禁 | todo | workflow | 2026-07-27 | - | 2026-07-27/todo/SPEC-20260727-01-gate.md |

## 模块文档清单

`, 'utf8');
    const specPath = path.join(docsDir, '2026-07-27/todo/SPEC-20260727-01-gate.md');
    fs.mkdirSync(path.dirname(specPath), { recursive: true });
    fs.writeFileSync(specPath, `---
spec_id: SPEC-20260727-01
status: todo
plan_ready: true
---

# 计划门禁

## 原子任务卡

### TASK-01: 增加一个结果

- **目标**：增加开工校验。
- **输入**：现有 CLI。
- **输出**：preflight 命令。
- **涉及文件**：\`bin/agent-docs.js\`
- **依赖**：无
- **执行步骤**：
  1. 注册命令。
  2. 返回退出码。
- **完成标准**：有效计划退出码为零。
- **验证命令**：\`node --test tests/commands.test.js\`

## 模块依赖
`, 'utf8');

    const success = runCli(['preflight', 'SPEC-20260727-01'], target);
    assert.equal(success.status, 0, success.stderr || success.stdout);

    const failure = runCli(['preflight', 'SPEC-UNKNOWN'], target);
    assert.equal(failure.status, 1);
    assert.match(failure.stdout, /SPEC_NOT_FOUND/);
  });
});
