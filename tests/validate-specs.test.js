'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const {
  validateDocs,
  parseAgentMd,
  parseSpecFrontmatter,
  parseAtomicTaskCards,
  validatePreflight,
} = require('../scripts/validate-specs');

const FIXTURE_ROOT = path.join(os.tmpdir(), `agent-docs-test-${process.pid}`);

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function rimraf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function validTask(id = 'TASK-01', dependency = '无') {
  return `### ${id}: 实现单一校验结果

- **目标**：实现一个可独立验证的结果。
- **输入**：现有校验器接口。
- **输出**：新增校验函数。
- **涉及文件**：\`scripts/validate-specs.js\`
- **依赖**：${dependency}
- **执行步骤**：
  1. 添加解析逻辑。
  2. 添加错误返回。
- **完成标准**：有效输入通过且无效输入返回稳定错误。
- **验证命令**：\`node --test tests/validate-specs.test.js\`
`;
}

function writePreflightFixture(docsDir, options = {}) {
  const {
    planReady = true,
    status = 'todo',
    tasks = validTask(),
  } = options;
  const stateDir = status;
  const completed = status === 'done' ? '2026-07-27' : '-';
  write(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-07-27
totals: { todo: ${status === 'todo' ? 1 : 0}, done: ${status === 'done' ? 1 : 0}, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260727-01 | 计划门禁 | ${status} | workflow | 2026-07-27 | ${completed} | 2026-07-27/${stateDir}/SPEC-20260727-01-gate.md |

## 模块文档清单

`);
  write(path.join(docsDir, `2026-07-27/${stateDir}/SPEC-20260727-01-gate.md`), `---
spec_id: SPEC-20260727-01
status: ${status}
plan_ready: ${planReady}
---

# 计划门禁

## 原子任务卡

${tasks}

## 模块依赖
`);
}

describe('validate-specs', () => {
  beforeEach(() => {
    rimraf(FIXTURE_ROOT);
    fs.mkdirSync(FIXTURE_ROOT, { recursive: true });
  });

  afterEach(() => {
    rimraf(FIXTURE_ROOT);
  });

  it('passes when frontmatter, path, and AGENT.md agree', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    write(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-06-05
totals: { todo: 1, done: 0, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260605-01 | 测试功能 | todo | test | 2026-06-05 | - | 2026-06-05/todo/SPEC-20260605-01-test.md |

## 模块文档清单

`);

    write(path.join(docsDir, '2026-06-05/todo/SPEC-20260605-01-test.md'), `---
spec_id: SPEC-20260605-01
title: 测试功能
status: todo
module: test
created: 2026-06-05
completed: null
---

# 测试功能
`);

    const result = validateDocs(docsDir);
    assert.equal(result.errors.length, 0);
    assert.equal(result.specs.length, 1);
  });

  it('detects STATUS_MISMATCH', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    write(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-06-05
totals: { todo: 1, done: 0, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260605-01 | 测试功能 | todo | test | 2026-06-05 | - | 2026-06-05/todo/SPEC-20260605-01-test.md |

## next

`);

    write(path.join(docsDir, '2026-06-05/todo/SPEC-20260605-01-test.md'), `---
spec_id: SPEC-20260605-01
title: 测试功能
status: done
module: test
created: 2026-06-05
completed: 2026-06-06
---

# 测试功能
`);

    const result = validateDocs(docsDir);
    assert.ok(result.errors.some((e) => e.type === 'STATUS_MISMATCH'));
  });

  it('detects PATH_STATUS_MISMATCH', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    write(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-06-05
totals: { todo: 0, done: 1, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260605-01 | 测试功能 | done | test | 2026-06-05 | 2026-06-06 | 2026-06-05/todo/SPEC-20260605-01-test.md |

## next

`);

    write(path.join(docsDir, '2026-06-05/todo/SPEC-20260605-01-test.md'), `---
spec_id: SPEC-20260605-01
title: 测试功能
status: done
module: test
created: 2026-06-05
completed: 2026-06-06
---

# 测试功能
`);

    const result = validateDocs(docsDir);
    assert.ok(result.errors.some((e) => e.type === 'PATH_STATUS_MISMATCH'));
  });

  it('detects FILE_NOT_FOUND', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    write(path.join(docsDir, 'AGENT.md'), `---
doc_type: agent_index
updated: 2026-06-05
totals: { todo: 1, done: 0, deprecated: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|
| SPEC-20260605-01 | 测试功能 | todo | test | 2026-06-05 | - | 2026-06-05/todo/SPEC-20260605-01-missing.md |

## next

`);

    const result = validateDocs(docsDir);
    assert.ok(result.errors.some((e) => e.type === 'FILE_NOT_FOUND'));
  });

  it('parseSpecFrontmatter reads null values', () => {
    const p = path.join(FIXTURE_ROOT, 's.md');
    write(p, `---
spec_id: SPEC-20260605-01
status: todo
completed: null
---
`);
    const fm = parseSpecFrontmatter(p);
    assert.equal(fm.spec_id, 'SPEC-20260605-01');
    assert.equal(fm.completed, null);
  });

  it('parseAgentMd reads totals', () => {
    const p = path.join(FIXTURE_ROOT, 'AGENT.md');
    write(p, `---
doc_type: agent_index
updated: 2026-06-05
totals: { todo: 2, done: 3, deprecated: 1 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|

## modules

`);
    const { frontmatter, specs } = parseAgentMd(p);
    assert.deepEqual(frontmatter.totals, { todo: 2, done: 3, deprecated: 1 });
    assert.equal(specs.length, 0);
  });

  it('parses atomic task cards and passes a ready plan', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    writePreflightFixture(docsDir);

    const content = fs.readFileSync(
      path.join(docsDir, '2026-07-27/todo/SPEC-20260727-01-gate.md'),
      'utf8',
    );
    assert.equal(parseAtomicTaskCards(content).length, 1);
    assert.equal(validatePreflight(docsDir, 'SPEC-20260727-01').errors.length, 0);
  });

  it('rejects a plan that is not marked ready', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    writePreflightFixture(docsDir, { planReady: false });

    const result = validatePreflight(docsDir, 'SPEC-20260727-01');
    assert.ok(result.errors.some((error) => error.type === 'PLAN_NOT_READY'));
  });

  it('rejects missing fields and unknown dependencies', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    const task = validTask('TASK-01', 'TASK-99').replace(
      '- **验证命令**：`node --test tests/validate-specs.test.js`',
      '- **验证命令**：<命令>',
    );
    writePreflightFixture(docsDir, { tasks: task });

    const result = validatePreflight(docsDir, 'SPEC-20260727-01');
    assert.ok(result.errors.some((error) => error.type === 'TASK_FIELD_INVALID'));
    assert.ok(result.errors.some((error) => error.type === 'UNKNOWN_DEPENDENCY'));
  });

  it('rejects cyclic task dependencies', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    writePreflightFixture(docsDir, {
      tasks: `${validTask('TASK-01', 'TASK-02')}\n${validTask('TASK-02', 'TASK-01')}`,
    });

    const result = validatePreflight(docsDir, 'SPEC-20260727-01');
    assert.ok(result.errors.some((error) => error.type === 'CYCLIC_DEPENDENCY'));
  });

  it('rejects a spec that is not todo', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    writePreflightFixture(docsDir, { status: 'done' });

    const result = validatePreflight(docsDir, 'SPEC-20260727-01');
    assert.ok(result.errors.some((error) => error.type === 'SPEC_NOT_TODO'));
  });
});

describe('templates', () => {
  it('spec.template.md has required sections', () => {
    const content = fs.readFileSync(
      path.join(__dirname, '../templates/spec.template.md'),
      'utf8',
    );
    for (const heading of [
      '## 目标 / 背景',
      '## 需求规格（验收标准）',
      '## 全量实现设计',
      '## 原子任务卡',
      '## 模块依赖',
      '## 涉及文件清单',
      '## 测试要求',
      '## 变更记录',
    ]) {
      assert.ok(content.includes(heading), `missing ${heading}`);
    }
    assert.equal(content.includes('## 架构对齐检查'), false);
  });

  it('module.template.md has required sections', () => {
    const content = fs.readFileSync(
      path.join(__dirname, '../templates/module.template.md'),
      'utf8',
    );
    for (const heading of [
      '## 模块职责',
      '## 公共接口 / 契约',
      '## API 端点',
      '## 关键设计决策',
      '## 依赖关系',
      '## 变更历史',
    ]) {
      assert.ok(content.includes(heading), `missing ${heading}`);
    }
  });
});
