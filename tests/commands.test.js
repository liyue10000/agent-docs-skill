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
    const result = runCli(['init', target]);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(target, 'docs/agent/AGENT.md')));
    assert.ok(fs.existsSync(path.join(target, 'docs/agent/_templates/spec.template.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude/skills/docs-management/SKILL.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude/skills/docs-management/agents/openai.yaml')));

    const validation = runCli(['validate'], target);
    assert.equal(validation.status, 0, validation.stderr);
  });

  it('installs the full skill into a custom destination', () => {
    const skillDir = path.join(FIXTURE_ROOT, '.codex/skills/docs-management');
    const result = runCli(['install-skill', '--skill-dir', skillDir]);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(skillDir, 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(skillDir, 'agents/openai.yaml')));
  });
});
