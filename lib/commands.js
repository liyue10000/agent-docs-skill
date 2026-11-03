"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { ingestDelveMind, formatIngestReport } = require("./ingest-delvemind");
const { syncSupplements } = require("./sync-supplements");
const {
  validateDocs,
  formatReport,
  validatePreflight,
  formatPreflightReport,
} = require("../scripts/validate-specs");

const PKG_ROOT = path.join(__dirname, "..");
const TEMPLATES_DIR = path.join(PKG_ROOT, "templates");
const SKILL_SRC = path.join(PKG_ROOT, "skills", "docs-management");
const RUNTIME_DIR = ".agent-docs";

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
  fs.writeFileSync(filePath, content, "utf8");
  console.log(`  created: ${filePath}`);
  return true;
}

function readTemplate(name) {
  return fs.readFileSync(path.join(TEMPLATES_DIR, name), "utf8");
}

function installRuntime(target) {
  const runtimeDest = path.join(target, RUNTIME_DIR);
  if (path.resolve(runtimeDest) === path.resolve(PKG_ROOT)) {
    console.log(`  runtime already active: ${runtimeDest}`);
    return runtimeDest;
  }
  for (const directory of ["bin", "lib", "scripts", "templates", "skills"]) {
    copyDirectory(
      path.join(PKG_ROOT, directory),
      path.join(runtimeDest, directory),
    );
  }
  fs.copyFileSync(
    path.join(PKG_ROOT, "package.json"),
    path.join(runtimeDest, "package.json"),
  );
  console.log(`  installed runtime: ${runtimeDest}`);
  return runtimeDest;
}

function resolveCliSource() {
  return path.join(PKG_ROOT, "bin", "agent-docs.js");
}

function isDirOnPath(dir) {
  const resolved = path.resolve(dir);
  return (process.env.PATH || "")
    .split(path.delimiter)
    .filter(Boolean)
    .some((entry) => path.resolve(entry) === resolved);
}

function pathExportLine(binDir) {
  const home = os.homedir();
  const resolved = path.resolve(binDir);
  if (resolved === path.resolve(path.join(home, ".local", "bin"))) {
    return 'export PATH="$HOME/.local/bin:$PATH"';
  }
  return `export PATH="${resolved}:$PATH"`;
}

function ensureShellPathExport(binDir) {
  const line = pathExportLine(binDir);
  const marker = "# agent-docs CLI";
  const block = `\n${marker}\n${line}\n`;
  const updated = [];
  const home = os.homedir();

  for (const fileName of [".bashrc", ".profile", ".zshrc"]) {
    const filePath = path.join(home, fileName);
    if (!fs.existsSync(filePath)) continue;
    const current = fs.readFileSync(filePath, "utf8");
    if (current.includes(marker) || current.includes(line)) continue;
    fs.appendFileSync(filePath, block, "utf8");
    updated.push(filePath);
  }

  return updated;
}

function installCliLink(binDir, { force = false } = {}) {
  const cliSource = resolveCliSource();
  if (!fs.existsSync(cliSource)) {
    throw new Error(`CLI source not found: ${cliSource}`);
  }
  fs.chmodSync(cliSource, 0o755);
  fs.mkdirSync(binDir, { recursive: true });

  const linkPath = path.join(binDir, "agent-docs");
  let existing = null;
  try {
    existing = fs.lstatSync(linkPath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  if (existing) {
    if (existing.isSymbolicLink()) {
      const currentTarget = fs.readlinkSync(linkPath);
      const resolvedCurrent = path.resolve(
        path.dirname(linkPath),
        currentTarget,
      );
      if (resolvedCurrent === path.resolve(cliSource)) {
        return { linkPath, cliSource, created: false };
      }
      if (!force) {
        throw new Error(
          `Refusing to overwrite existing symlink ${linkPath} -> ${currentTarget} (use --force)`,
        );
      }
      fs.unlinkSync(linkPath);
    } else if (!force) {
      throw new Error(
        `Refusing to overwrite existing file ${linkPath} (use --force)`,
      );
    } else {
      fs.rmSync(linkPath, { force: true });
    }
  }

  fs.symlinkSync(cliSource, linkPath);
  return { linkPath, cliSource, created: true };
}

async function installCli(args = [], { exitOnError = true } = {}) {
  const binDir = path.resolve(
    parseFlag(args, "--bin-dir") || path.join(os.homedir(), ".local", "bin"),
  );
  const noPath = hasFlag(args, "--no-path");
  const force = hasFlag(args, "--force");
  const warnings = [];

  try {
    const linked = installCliLink(binDir, { force });
    const onPath = isDirOnPath(binDir);
    let pathFiles = [];
    let pathUpdated = false;

    if (!onPath && !noPath) {
      pathFiles = ensureShellPathExport(binDir);
      pathUpdated = pathFiles.length > 0;
      if (!pathUpdated) {
        warnings.push(
          `PATH does not include ${binDir}; add it manually or re-open your shell after exporting it.`,
        );
      }
    }

    console.log(`Installed CLI → ${linked.linkPath}`);
    console.log(`  source: ${linked.cliSource}`);
    console.log(
      `  ${linked.created ? "created" : "unchanged"} symlink in ${binDir}`,
    );
    if (onPath) {
      console.log(
        "  PATH: ok (current shell can resolve agent-docs after hash -r)",
      );
    } else if (pathUpdated) {
      console.log(`  PATH: appended export to ${pathFiles.join(", ")}`);
      console.log(
        "  Open a new shell (or run: hash -r) then: agent-docs --help",
      );
    } else if (noPath) {
      console.log("  PATH: skipped (--no-path)");
    }

    for (const warning of warnings) {
      console.log(`  warn: ${warning}`);
    }

    return {
      binDir,
      linkPath: linked.linkPath,
      cliSource: linked.cliSource,
      pathUpdated,
      onPath,
      warnings,
      created: linked.created,
    };
  } catch (error) {
    console.error(`install-cli failed: ${error.message}`);
    if (exitOnError) process.exit(1);
    warnings.push(error.message);
    return {
      binDir,
      linkPath: path.join(binDir, "agent-docs"),
      cliSource: resolveCliSource(),
      pathUpdated: false,
      onPath: false,
      warnings,
      created: false,
      error,
    };
  }
}

async function init(args) {
  const target = path.resolve(
    args[0] && !args[0].startsWith("-") ? args[0] : process.cwd(),
  );
  const docsDir = path.join(target, "docs", "agent");
  const date = today();

  console.log(`Initializing agent-docs in ${target}\n`);

  const dirs = [
    path.join(docsDir, "_templates"),
    path.join(docsDir, "modules"),
    path.join(docsDir, "inbox"),
    path.join(docsDir, "refs"),
    path.join(docsDir, "supplements"),
    path.join(docsDir, "deprecated"),
    path.join(docsDir, date, "todo"),
    path.join(docsDir, date, "done"),
    path.join(docsDir, date, "deprecated"),
  ];
  for (const d of dirs) {
    fs.mkdirSync(d, { recursive: true });
  }

  const agentTpl = readTemplate("AGENT.md.template").replace(
    /YYYY-MM-DD/g,
    date,
  );
  const doneTpl = readTemplate("DONE.md.template").replace(
    /YYYY-MM-DD/g,
    date,
  );
  const readmeTpl = readTemplate("README.md.template");
  const specTpl = readTemplate("spec.template.md");
  const moduleTpl = readTemplate("module.template.md");
  const refTpl = readTemplate("ref.template.md");

  writeIfMissing(path.join(docsDir, "AGENT.md"), agentTpl);
  writeIfMissing(path.join(docsDir, "DONE.md"), doneTpl);
  writeIfMissing(path.join(docsDir, "README.md"), readmeTpl);
  writeIfMissing(path.join(docsDir, "_templates", "spec.template.md"), specTpl);
  writeIfMissing(
    path.join(docsDir, "_templates", "module.template.md"),
    moduleTpl,
  );
  writeIfMissing(path.join(docsDir, "_templates", "ref.template.md"), refTpl);
  writeIfMissing(
    path.join(docsDir, "_templates", "supplement.template.md"),
    readTemplate("supplement.template.md"),
  );

  // Keep a project-local runtime so commands remain available after an npx
  // cache entry disappears and without requiring a global npm link/install.
  installRuntime(target);

  // Install into the selected agent directory without depending on this
  // package's location inside any particular source repository.
  const customSkillDir = parseFlag(args, "--skill-dir");
  const skillDest = customSkillDir
    ? path.resolve(customSkillDir)
    : path.join(
        target,
        hasFlag(args, "--cursor") ? ".cursor" : ".claude",
        "skills",
        "docs-management",
      );
  if (!fs.existsSync(path.join(skillDest, "SKILL.md"))) {
    copyDirectory(SKILL_SRC, skillDest);
    console.log(`  created: ${path.join(skillDest, "SKILL.md")}`);
  } else {
    console.log(`  skip (exists): ${path.join(skillDest, "SKILL.md")}`);
  }

  // Hint for package.json script
  const pkgPath = path.join(target, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      pkg.scripts = pkg.scripts || {};
      if (!pkg.scripts["spec:validate"]) {
        pkg.scripts["spec:validate"] =
          "node .agent-docs/bin/agent-docs.js validate";
      }
      if (!pkg.scripts["spec:preflight"]) {
        pkg.scripts["spec:preflight"] =
          "node .agent-docs/bin/agent-docs.js preflight";
      }
      fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
      console.log(
        '  updated: package.json → scripts["spec:validate"], scripts["spec:preflight"]',
      );
    } catch (e) {
      console.log(`  warn: could not update package.json (${e.message})`);
    }
  }

  if (!hasFlag(args, "--no-cli")) {
    console.log("");
    await installCli(args, { exitOnError: false });
  }

  console.log(`
Done. Next steps:
  1. Read docs/agent/AGENT.md — todo registry only
     (未关闭开发线 + todo SPEC + open 开放问题)
  2. New feature → docs/agent/<today>/todo/SPEC-YYYYMMDD-NN-<slug>.md,
     register the row in AGENT.md before coding
  3. Open decisions → confirm one by one, write supplements/
  4. On completion: move the AGENT.md row into docs/agent/DONE.md
  5. Run: agent-docs validate   (or: npm run spec:validate)
`);
}

async function validate(args) {
  const docsDirFlag = parseFlag(args, "--docs-dir");
  const docsDir = docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), "docs", "agent");

  const result = validateDocs(docsDir);
  console.log(formatReport(result));
  process.exit(result.errors.length === 0 ? 0 : 1);
}

async function preflight(args) {
  const specId = args[0] && !args[0].startsWith("-") ? args[0] : null;
  if (!specId) {
    console.error(
      "Missing spec_id. Usage: agent-docs preflight <spec-id> [--docs-dir <path>]",
    );
    process.exit(1);
  }

  const docsDirFlag = parseFlag(args, "--docs-dir");
  const docsDir = docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), "docs", "agent");
  const result = validatePreflight(docsDir, specId);
  console.log(formatPreflightReport(result));
  process.exit(result.errors.length === 0 ? 0 : 1);
}

async function installSkill(args) {
  const targetRoot = resolveSkillDest(args);
  const destFile = path.join(targetRoot, "SKILL.md");
  copyDirectory(SKILL_SRC, targetRoot);
  console.log(`Installed docs-management skill → ${destFile}`);
}

function resolveSkillDest(args) {
  const usePersonal = hasFlag(args, "--personal");
  const customSkillDir = parseFlag(args, "--skill-dir");
  if (customSkillDir) return path.resolve(customSkillDir);
  if (usePersonal)
    return path.join(os.homedir(), ".cursor", "skills", "docs-management");
  const target = path.resolve(parseFlag(args, "--target") || process.cwd());
  const agentDir = hasFlag(args, "--cursor") ? ".cursor" : ".claude";
  return path.join(target, agentDir, "skills", "docs-management");
}

function isDocsManagementSkill(skillFile) {
  if (!fs.existsSync(skillFile)) return false;
  const content = fs.readFileSync(skillFile, "utf8");
  return /^name:\s*"?docs-management"?/m.test(content);
}

async function uninstallSkill(args) {
  const targetRoot = resolveSkillDest(args);
  const skillFile = path.join(targetRoot, "SKILL.md");

  if (!fs.existsSync(targetRoot)) {
    console.log(`Skill not installed (missing ${targetRoot})`);
    return;
  }

  if (!fs.existsSync(skillFile)) {
    console.error(`Refusing to remove ${targetRoot}: no SKILL.md found`);
    process.exit(1);
  }

  if (!hasFlag(args, "--force") && !isDocsManagementSkill(skillFile)) {
    console.error(
      `Refusing to remove ${targetRoot}: SKILL.md is not docs-management (use --force)`,
    );
    process.exit(1);
  }

  fs.rmSync(targetRoot, { recursive: true, force: true });
  console.log(`Uninstalled docs-management skill from ${targetRoot}`);
}

async function ingest(args) {
  const input = args.find((a) => !a.startsWith("-"));
  if (!input) {
    console.error(
      "Missing input path. Usage: agent-docs ingest <zip-or-dir> [--docs-dir <path>] [--module <key>] [--force]",
    );
    process.exit(1);
  }

  const docsDirFlag = parseFlag(args, "--docs-dir");
  const docsDir = docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), "docs", "agent");
  const moduleKey = parseFlag(args, "--module") || "imported";
  const force = hasFlag(args, "--force");

  try {
    const result = ingestDelveMind(input, {
      docsDir,
      module: moduleKey,
      force,
    });
    console.log(formatIngestReport(result));
    process.exit(0);
  } catch (error) {
    console.error(`ingest failed: ${error.message}`);
    process.exit(1);
  }
}

function resolveDocsDirFromArgs(args) {
  const docsDirFlag = parseFlag(args, "--docs-dir");
  return docsDirFlag
    ? path.resolve(docsDirFlag)
    : path.join(process.cwd(), "docs", "agent");
}

async function syncSupplementsCmd(args) {
  const docsDir = resolveDocsDirFromArgs(args);
  let supId = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--docs-dir") {
      i += 1;
      continue;
    }
    if (!args[i].startsWith("-")) {
      supId = args[i];
      break;
    }
  }

  try {
    const result = syncSupplements(docsDir, { supId });
    console.log(`🔄 sync-supplements: ${docsDir}`);
    if (supId) console.log(`   sup_id: ${supId}`);
    console.log(
      `   updated task card indexes (legacy): ${result.updated.length}`,
    );
    result.updated.forEach((tcId) => console.log(`  ✓ ${tcId}`));
    if (result.updated.length === 0) {
      console.log(
        "  (no legacy task card indexes to update — taskcard 已废弃，常规为 no-op)",
      );
    }
    console.log("\n下一步: agent-docs validate");
  } catch (error) {
    console.error(`sync-supplements failed: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  init,
  validate,
  preflight,
  installSkill,
  uninstallSkill,
  resolveSkillDest,
  installCli,
  ingest,
  syncSupplements: syncSupplementsCmd,
};
