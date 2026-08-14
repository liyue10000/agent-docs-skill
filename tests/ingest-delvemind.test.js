'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');

const { ingestDelveMind, makePackId, slugify } = require('../lib/ingest-delvemind');
const { parseAgentMd } = require('../scripts/validate-specs');

const FIXTURE_ROOT = path.join(os.tmpdir(), `agent-docs-ingest-test-${process.pid}`);
const PACKAGE_ROOT = path.join(__dirname, '..');
const CLI = path.join(PACKAGE_ROOT, 'bin', 'agent-docs.js');

function writeAgentSkeleton(docsDir) {
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(
    path.join(docsDir, 'AGENT.md'),
    `---
doc_type: agent_index
updated: 2026-08-14
totals: { todo: 0, done: 0, deprecated: 0 }
inbox: { packs: 0 }
---

# Agent 文档索引

## 状态总览（机器可读表）

| spec_id | 标题 | status | module | created | completed | path |
|---------|------|--------|--------|---------|-----------|------|

## 来源包（Inbox）

| pack_id | title | imported | specs | path |
|---------|-------|----------|-------|------|

## 模块文档清单

| module | 职责一句话 | path |
|--------|-----------|------|
| workflow | workflow | modules/workflow.md |

`,
    'utf8',
  );
  fs.mkdirSync(path.join(docsDir, 'modules'), { recursive: true });
  fs.writeFileSync(path.join(docsDir, 'modules/workflow.md'), '# workflow\n', 'utf8');
}

function writeMiniPackage(root) {
  const manifest = {
    exported_at: '2026-08-13T05:31:16.470Z',
    node_count: 6,
    root_node_id: 'root1',
    nodes: [
      {
        id: 'root1',
        parent_id: null,
        children_ids: ['specA', 'specB'],
        depth: 0,
        title: '测试包',
        document_type: null,
        path: 'tree/测试包.md',
      },
      {
        id: 'specA',
        parent_id: 'root1',
        children_ids: ['planA'],
        depth: 1,
        title: 'Detail Spec: Alpha 功能',
        document_type: 'detailed_spec',
        path: 'tree/测试包/Detail Spec - Alpha.md',
      },
      {
        id: 'planA',
        parent_id: 'specA',
        children_ids: ['taskA1', 'taskA2'],
        depth: 2,
        title: 'Implementation Plan: planA',
        document_type: 'implementation_plan',
        path: 'tree/测试包/Detail Spec - Alpha/Implementation Plan - planA.md',
      },
      {
        id: 'taskA1',
        parent_id: 'planA',
        children_ids: [],
        depth: 3,
        title: 'Task Card: 实现 Alpha 第一步',
        document_type: 'task_card',
        path: 'tree/测试包/Detail Spec - Alpha/Implementation Plan - planA/Task Card - step1.md',
      },
      {
        id: 'taskA2',
        parent_id: 'planA',
        children_ids: [],
        depth: 3,
        title: 'Task Card: 实现 Alpha 第二步',
        document_type: 'task_card',
        path: 'tree/测试包/Detail Spec - Alpha/Implementation Plan - planA/Task Card - step2.md',
      },
      {
        id: 'specB',
        parent_id: 'root1',
        children_ids: [],
        depth: 1,
        title: 'Detail Spec: Beta 功能',
        document_type: 'detailed_spec',
        path: 'tree/测试包/Detail Spec - Beta.md',
      },
    ],
  };

  fs.mkdirSync(path.join(root, 'tree', '测试包', 'Detail Spec - Alpha', 'Implementation Plan - planA'), {
    recursive: true,
  });
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  fs.writeFileSync(path.join(root, 'tree/测试包.md'), '# 测试包\n', 'utf8');
  fs.writeFileSync(
    path.join(root, 'tree/测试包/Detail Spec - Alpha.md'),
    '# Detail Spec: Alpha 功能\n\n## 验收与测试契约\n\n- AC-1\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'tree/测试包/Detail Spec - Beta.md'),
    '# Detail Spec: Beta 功能\n\n## 验收与测试契约\n\n- AC-1\n',
    'utf8',
  );
  const taskTpl = (title) => `# Task Card: ${title}

## 任务卡状态与角色
核心任务说明。

## 继承上下文
上游规格约束。

## 修改范围与接口契约
\`SEMANTIC_PATH:alpha_module\`

## 实施步骤与验证
1. 编写实现代码。
2. 运行单元测试验证。

## Closeout 记录
| id | name | closeout_status | completion_criteria |
| --- | --- | --- | --- |
| C1 | 验收 | pending_acceptance | 测试全部通过 |
`;
  fs.writeFileSync(
    path.join(root, 'tree/测试包/Detail Spec - Alpha/Implementation Plan - planA/Task Card - step1.md'),
    taskTpl('实现 Alpha 第一步'),
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'tree/测试包/Detail Spec - Alpha/Implementation Plan - planA/Task Card - step2.md'),
    taskTpl('实现 Alpha 第二步'),
    'utf8',
  );
}

describe('ingest-delvemind', () => {
  beforeEach(() => {
    fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
    fs.mkdirSync(FIXTURE_ROOT, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
  });

  it('makePackId builds stable pack id', () => {
    const id = makePackId({ exported_at: '2026-08-13T05:31:16.470Z', root_node_id: 'qiBJIbh3' });
    assert.match(id, /^DM-20260813-qiBJIbh3/);
  });

  it('slugify strips detail spec prefix', () => {
    assert.equal(slugify('Detail Spec: Alpha 功能'), 'alpha-功能');
  });

  it('ingests directory into todo specs and inbox', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    const pkgDir = path.join(FIXTURE_ROOT, 'package');
    writeAgentSkeleton(docsDir);
    writeMiniPackage(pkgDir);

    const result = ingestDelveMind(pkgDir, { docsDir, module: 'imported' });
    assert.equal(result.created.length, 2);
    assert.equal(result.skipped.length, 0);
    assert.ok(fs.existsSync(result.inboxPath));

    const { specs } = parseAgentMd(path.join(docsDir, 'AGENT.md'));
    assert.equal(specs.filter((s) => s.status === 'todo').length, 2);
    assert.ok(fs.readFileSync(path.join(docsDir, specs[0].path), 'utf8').includes('source: delvemind'));
    assert.ok(fs.readFileSync(path.join(docsDir, 'AGENT.md'), 'utf8').includes('## 来源包（Inbox）'));
    assert.ok(fs.existsSync(path.join(docsDir, 'modules/imported.md')));
  });

  it('skips duplicate source_node_id on second ingest', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    const pkgDir = path.join(FIXTURE_ROOT, 'package');
    writeAgentSkeleton(docsDir);
    writeMiniPackage(pkgDir);

    ingestDelveMind(pkgDir, { docsDir });
    const second = ingestDelveMind(pkgDir, { docsDir });
    assert.equal(second.created.length, 0);
    assert.equal(second.skipped.length, 2);
  });

  it('CLI ingest command works on mini package', () => {
    const docsDir = path.join(FIXTURE_ROOT, 'docs/agent');
    const pkgDir = path.join(FIXTURE_ROOT, 'package');
    writeAgentSkeleton(docsDir);
    writeMiniPackage(pkgDir);

    const result = spawnSync(process.execPath, [CLI, 'ingest', pkgDir, '--docs-dir', docsDir], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /created: 2/);
  });
});
