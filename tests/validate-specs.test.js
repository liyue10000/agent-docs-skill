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
} = require('../scripts/validate-specs');

const FIXTURE_ROOT = path.join(os.tmpdir(), `agent-docs-test-${process.pid}`);

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function rimraf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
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
