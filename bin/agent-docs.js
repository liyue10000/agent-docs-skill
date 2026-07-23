#!/usr/bin/env node
'use strict';

const { init, validate, installSkill } = require('../lib/commands');

const [,, cmd, ...args] = process.argv;

const help = `Usage: agent-docs <command> [options]

Commands:
  init [target-dir] [--cursor]   Scaffold docs/agent/ + install skill (default: cwd)
       [--skill-dir <path>]      Install skill into a custom agent directory
  validate [--docs-dir <path>]   Validate three-way consistency
  install-skill [--cursor] [--personal] [--target <dir>] [--skill-dir <path>]
                                 Install docs-management skill
                                 (default: .claude/skills; --cursor → .cursor/skills;
                                  --personal → ~/.cursor/skills/docs-management)

Examples:
  agent-docs init
  agent-docs init ./my-project
  agent-docs init ./my-project --cursor
  agent-docs init ./my-project --skill-dir ./.codex/skills/docs-management
  agent-docs validate
  agent-docs validate --docs-dir ./docs/agent
  agent-docs install-skill
  agent-docs install-skill --cursor
  agent-docs install-skill --personal
`;

async function main() {
  if (!cmd || cmd === '-h' || cmd === '--help') {
    console.log(help);
    process.exit(cmd ? 0 : 1);
  }

  const commands = {
    init,
    validate,
    'install-skill': installSkill,
  };

  if (!commands[cmd]) {
    console.error(`Unknown command: ${cmd}\n`);
    console.log(help);
    process.exit(1);
  }

  await commands[cmd](args);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
