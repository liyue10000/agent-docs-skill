'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  validateDocs,
  formatReport,
  validatePreflight,
  formatPreflightReport,
} = require('../scripts/validate-specs');

const PKG_ROOT = path.join(__dirname, '..');
const TEMPLATES_DIR = path.join(PKG_ROOT, 'templates');
const SKILL_SRC = path.join(PKG_ROOT, 'skills', 'docs-management');
const RUNTIME_DIR = '.agent-docs';

function today() {
  return new Date().toISOString().slice(0, 10);
}

function parseFlag(args, name) {
  const idx = args.indexOf(name);
  if (idx === -1) return null;
  return args[idx + 1] || null;
}

function hasFlag(args, name) {
  return args.includes(name);
}

function copyDirectory(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

function writeIfMissing(filePath, content) {
  if (fs.existsSync(filePath)) {
    console.log(`  skip (exists): ${filePath}`);
    return false;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`  created: ${filePath}`);
  return true;
}

function readTemplate(name) {
  return fs.readFileSync(path.join(TEMPLATES_DIR, name), 'utf8');
}

function installRuntime(target) {
  const runtimeDest = path.join(target, RUNTIME_DIR);
  if (path.resolve(runtimeDest) === path.resolve(PKG_ROOT)) {
    console.log(`  runtime already active: ${runtimeDest}`);
    return runtimeDest;
  }
  for (const directory of ['bin', 'lib', 'scripts', 'templates', 'skills']) {
    copyDirectory(path.join(PKG_ROOT, directory), path.join(runtimeDest, directory));
  }
  fs.copyFileSync(path.join(PKG_ROOT, 'package.json'), path.join(runtimeDest, 'package.json'));
  console.log(`  installed runtime: ${runtimeDest}`);
  return runtimeDest;
}

async function init(args) {
  const target = path.resolve(args[0] && !args[0].startsWith('-') ? args[0] : process.cwd());
  const docsDir = path.join(target, 'docs', 'agent');
  const date = today();

  console.log(`Initializing agent-docs in ${target}\n`);

  const dirs = [
    path.join(docsDir, '_templates'),
    path.join(docsDir, 'modules'),
    path.join(docsDir, date, 'todo'),
    path.join(docsDir, date, 'done'),
    path.join(docsDir, date, 'deprecated'),
  ];
  for (const d of dirs) {
    fs.mkdirSync(d, { recursive: true });
  }

  const agentTpl = readTemplate('AGENT.md.template').replace(/YYYY-MM-DD/g, date);
  const readmeTpl = readTemplate('README.md.template');
  const specTpl = readTemplate('spec.template.md');
  const moduleTpl = readTemplate('module.template.md');

  writeIfMissing(path.join(docsDir, 'AGENT.md'), agentTpl);
  writeIfMissing(path.join(docsDir, 'README.md'), readmeTpl);
  writeIfMissing(path.join(docsDir, '_templates', 'spec.template.md'), specTpl);
  writeIfMissing(path.join(docsDir, '_templates', 'module.template.md'), moduleTpl);

  // Keep a project-local runtime so commands remain available after an npx
  // cache entry disappears and without requiring a global npm link/install.
  installRuntime(target);

  // Install into the selected agent directory without depending on this
  // package's location inside any particular source repository.
  const customSkillDir = parseFlag(args, '--skill-dir');
  const skillDest = customSkillDir
    ? path.resolve(customSkillDir)
    : path.join(
        target,
        hasFlag(args, '--cursor') ? '.cursor' : '.claude',
        'skills',
        'docs-management',
      );
  if (!fs.existsSync(path.join(skillDest, 'SKILL.md'))) {
    copyDirectory(SKILL_SRC, skillDest);
    console.log(`  created: ${path.join(skillDest, 'SKILL.md')}`);
  } else {
    console.log(`  skip (exists): ${path.join(skillDest, 'SKILL.md')}`);
  }

  // Hint for package.json script
  const pkgPath = path.join(target, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      pkg.scripts = pkg.scripts || {};
      if (!pkg.scripts['spec:validate']) {
        pkg.scripts['spec:validate'] = 'node .agent-docs/bin/agent-docs.js validate';
      }
      if (!pkg.scripts['spec:preflight']) {
        pkg.scripts['spec:preflight'] = 'node .agent-docs/bin/agent-docs.js preflight';
      }
      fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
      console.log('  updated: package.json → scripts["spec:validate"], scripts["spec:preflight"]');
    } catch (e) {
      console.log(`  warn: could not update package.json (${e.message})`);
    }
  }

  console.log(`
Done. Next steps:
  1. Edit docs/agent/AGENT.md and add your modules
  2. Create module docs under docs/agent/modules/
  3. Add CLAUDE.md / Cursor rule pointing to docs-management skill
  4. Run: npm run spec:validate
`);
}

async function validate(args) {
  const docsDirFlag = parseFlag(args, '--docs-dir');
  const docsDir = docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), 'docs', 'agent');

  const result = validateDocs(docsDir);
  console.log(formatReport(result));
  process.exit(result.errors.length === 0 ? 0 : 1);
}

async function preflight(args) {
  const specId = args[0] && !args[0].startsWith('-') ? args[0] : null;
  if (!specId) {
    console.error('Missing spec_id. Usage: agent-docs preflight <spec-id> [--docs-dir <path>]');
    process.exit(1);
  }

  const docsDirFlag = parseFlag(args, '--docs-dir');
  const docsDir = docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), 'docs', 'agent');
  const result = validatePreflight(docsDir, specId);
  console.log(formatPreflightReport(result));
  process.exit(result.errors.length === 0 ? 0 : 1);
}

async function installSkill(args) {
  const usePersonal = hasFlag(args, '--personal');
  const customSkillDir = parseFlag(args, '--skill-dir');
  const targetRoot = customSkillDir
    ? path.resolve(customSkillDir)
    : usePersonal
    ? path.join(os.homedir(), '.cursor', 'skills', 'docs-management')
    : path.join(
        path.resolve(parseFlag(args, '--target') || process.cwd()),
        hasFlag(args, '--cursor')
          ? path.join('.cursor', 'skills', 'docs-management')
          : path.join('.claude', 'skills', 'docs-management'),
      );

  const destFile = path.join(targetRoot, 'SKILL.md');
  copyDirectory(SKILL_SRC, targetRoot);
  console.log(`Installed docs-management skill → ${destFile}`);
}

module.exports = { init, validate, preflight, installSkill };
