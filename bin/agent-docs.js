#!/usr/bin/env node
"use strict";

const {
  init,
  validate,
  preflight,
  installSkill,
  uninstallSkill,
  installCli,
  ingest,
  syncSupplements,
} = require("../lib/commands");

const [, , cmd, ...args] = process.argv;

const help = `Usage: agent-docs <command> [options]

Commands:
  init [target-dir] [--cursor]   Scaffold docs/agent/ + install skill (default: cwd)
       [--skill-dir <path>]      Install skill into a custom agent directory
       [--no-cli]                Skip installing the agent-docs command on PATH
  install-cli [--bin-dir <path>] [--no-path] [--force]
                                 Symlink agent-docs into ~/.local/bin (or --bin-dir)
                                 and ensure that directory is exported on PATH
  ingest <zip-or-dir> [--docs-dir <path>] [--module <key>] [--force]
                                 Import DelveMind package → inbox archive + refs
                                 pointers (archive-only; no taskcard stubs)
  validate [--docs-dir <path>]   Validate three-way consistency
  sync-supplements [sup-id] [--docs-dir <path>]
                                 (legacy) Propagate confirmed open questions to
                                 impacted Task Card indexes; no-op when no legacy
                                 TC indexes exist (taskcard deprecated)
  preflight <spec-id> [--docs-dir <path>]
                                 Block coding until the SPEC's 「## 原子任务卡」
                                 TASK-NN cards are complete and dependency-acyclic
  install-skill [--cursor] [--personal] [--target <dir>] [--skill-dir <path>]
                                 Install docs-management skill
                                 (default: .claude/skills; --cursor → .cursor/skills;
                                  --personal → ~/.cursor/skills/docs-management)
  uninstall-skill [--cursor] [--personal] [--target <dir>] [--skill-dir <path>] [--force]
                                 Remove docs-management skill from the same destinations

Examples:
  agent-docs install-cli
  agent-docs install-cli --bin-dir /usr/local/bin --force
  agent-docs init
  agent-docs init ./my-project --cursor
  agent-docs init ./my-project --no-cli
  agent-docs ingest ./delvemind-pack.zip
  agent-docs ingest ./delvemind-pack.zip --module platform --force
  agent-docs validate
  agent-docs sync-supplements
  agent-docs sync-supplements SUP-20260814-01
  agent-docs preflight SPEC-20260727-01
  agent-docs install-skill --cursor
  agent-docs uninstall-skill --cursor
  agent-docs uninstall-skill --target ./my-project
`;

async function main() {
  if (!cmd || cmd === "-h" || cmd === "--help") {
    console.log(help);
    process.exit(cmd ? 0 : 1);
  }

  const commands = {
    init,
    validate,
    "sync-supplements": syncSupplements,
    preflight,
    "install-skill": installSkill,
    "uninstall-skill": uninstallSkill,
    "install-cli": installCli,
    ingest,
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
