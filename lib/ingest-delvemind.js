"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const {
  parseAgentMd,
  parseTaskCardTable,
} = require("../scripts/validate-specs");

const MAX_PATH_LEN = 200;

function today() {
  return new Date().toISOString().slice(0, 10);
}

function slugify(text) {
  return (
    text
      .replace(/^Detail Spec:\s*/i, "")
      .replace(/^Task Card:\s*/i, "")
      .replace(/^Implementation Plan:\s*/i, "")
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fff]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "item"
  );
}

function buildRefIndex({
  refId,
  docType,
  packId,
  sourceNodeId,
  sourceInboxPath,
  title,
}) {
  const whenRows =
    docType === "detailed_spec"
      ? `| 接口/字段/数据模型 | 数据模型、接口契约 |\n| 验收标准 | 验收与测试契约 |`
      : `| 任务依赖/顺序 | 依赖关系、实施顺序 |`;

  return `---
ref_id: ${refId}
doc_type: ${docType}
pack_id: ${packId}
source_node_id: ${sourceNodeId}
source_inbox_path: ${sourceInboxPath}
---

# 参照：${title}

> **不是开发主文档。** 仅在关联内容模糊时，按需读取 \`source_inbox_path\` 的**相关章节**。
> 原文仅为归档证据，不驱动状态；现行开发载体是日期目录下的 day SPEC。

## 何时取回

| 模糊点 | 建议阅读章节 |
|--------|-------------|
${whenRows}

## 原文路径

\`\`\`text
docs/agent/${sourceInboxPath}
\`\`\`
`;
}

function buildNodeMaps(manifest) {
  const byId = new Map();
  manifest.nodes.forEach((node) =>
    byId.set(node.id, { ...node, children: node.children_ids || [] }),
  );
  return byId;
}

function readPackageManifest(packageRoot) {
  const manifestPath = path.join(packageRoot, "manifest.json");
  if (!fs.existsSync(manifestPath))
    throw new Error(`manifest.json not found in ${packageRoot}`);
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function resolveNodeFilePath(packageRoot, node) {
  const direct = path.join(packageRoot, node.path);
  if (fs.existsSync(direct)) return direct;
  const byNodeId = findFileByNodeId(path.join(packageRoot, "tree"), node.id);
  if (byNodeId) return byNodeId;
  const base = path.basename(node.path);
  const byBase = findFileByBasename(path.join(packageRoot, "tree"), base);
  if (byBase) return byBase;
  const parentDir = path.join(packageRoot, path.dirname(node.path));
  if (fs.existsSync(parentDir)) {
    const prefix = base.replace(/\.md$/i, "").slice(0, 24);
    const fuzzy = fs
      .readdirSync(parentDir)
      .find((n) => n.startsWith(prefix) && n.endsWith(".md"));
    if (fuzzy) return path.join(parentDir, fuzzy);
  }
  return null;
}

function findFileByNodeId(dir, nodeId) {
  if (!fs.existsSync(dir)) return null;
  const needle = `<!-- node_id: ${nodeId} -->`;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith(".md")) {
      if (fs.readFileSync(full, "utf8").slice(0, 512).includes(needle))
        return full;
    } else if (entry.isDirectory()) {
      const nested = findFileByNodeId(full, nodeId);
      if (nested) return nested;
    }
  }
  return null;
}

function findFileByBasename(dir, basename) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === basename) return full;
    if (entry.isDirectory()) {
      const nested = findFileByBasename(full, basename);
      if (nested) return nested;
    }
  }
  return null;
}

function makePackId(manifest) {
  const exported = (manifest.exported_at || "").slice(0, 10).replace(/-/g, "");
  const shortId = (manifest.root_node_id || "pack").slice(0, 8);
  return `DM-${exported || today().replace(/-/g, "")}-${shortId}`;
}

function materializePackage(inputPath, inboxDest) {
  const stat = fs.statSync(inputPath);
  if (stat.isDirectory()) {
    fs.mkdirSync(inboxDest, { recursive: true });
    fs.cpSync(inputPath, inboxDest, { recursive: true });
    return inboxDest;
  }
  if (!inputPath.endsWith(".zip"))
    throw new Error(`Unsupported input: ${inputPath}`);
  const { execSync } = require("child_process");
  fs.mkdirSync(inboxDest, { recursive: true });
  const scriptPath = path.join(
    os.tmpdir(),
    `agent-docs-unzip-${process.pid}.py`,
  );
  const py = `import zipfile
from pathlib import Path
zpath = ${JSON.stringify(path.resolve(inputPath))}
dest = Path(${JSON.stringify(inboxDest)})
dest.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(zpath) as z:
    for i, info in enumerate(z.infolist()):
        raw = info.filename
        try: name = raw.encode('cp437').decode('utf-8')
        except Exception: name = raw
        target = dest / name
        if info.is_dir() or raw.endswith('/'):
            target.mkdir(parents=True, exist_ok=True); continue
        target.parent.mkdir(parents=True, exist_ok=True)
        if len(str(target)) > ${MAX_PATH_LEN}:
            leaf = Path(name).name
            target = target.parent / f"{Path(leaf).stem[:40]}__{i}{Path(leaf).suffix}"
        with z.open(info) as src, open(target, 'wb') as dst: dst.write(src.read())
`;
  fs.writeFileSync(scriptPath, py, "utf8");
  try {
    execSync(`python3 ${JSON.stringify(scriptPath)}`, { stdio: "pipe" });
  } finally {
    fs.unlinkSync(scriptPath);
  }
  return inboxDest;
}

function ensureAgentSections(content) {
  let c = content;
  if (!c.includes("oq_totals:")) {
    c = c.replace(
      /(totals: \{ todo: \d+, done: \d+, deprecated: \d+ \}\n)/,
      `$1oq_totals: { open: 0, resolved: 0, deferred: 0, waived: 0 }\n`,
    );
  }
  if (c.includes("## 状态总览") && !c.includes("## 功能规格总览")) {
    c = c.replace("## 状态总览", "## 功能规格总览（手写功能）");
  }
  if (!c.includes("## 来源包（Inbox）")) {
    c = c.replace(
      /(## 功能规格总览[\s\S]+?\n\n)(## 模块文档清单)/,
      `$1## 来源包（Inbox）\n\n| pack_id | title | imported | task_cards | refs | path |\n|---------|-------|----------|------------|------|------|\n\n$2`,
    );
  }
  if (!c.includes("## 开放问题总览")) {
    c = c.replace(
      /(## 来源包（Inbox）[\s\S]+?\n\n)(## 模块文档清单)/,
      `$1## 开放问题总览（补充决策）\n\n> 从归档原文提取开放决策，**逐条向用户确认**后写入 \`supplements/<pack_id>/\`。\n\n| sup_id | decision_ids | 问题摘要 | status | pack_id | decided | supplement_path | impacts_tc |\n|--------|--------------|----------|--------|---------|---------|-----------------|------------|\n\n$2`,
    );
  }
  return c;
}

function parseInboxTable(content) {
  const match = content.match(/\| pack_id \| title \| imported[\s\S]+?\n\n/);
  if (!match) return [];
  return match[0]
    .split("\n")
    .slice(2)
    .filter((row) => row.trim().startsWith("|") && !row.includes("---"))
    .map((row) => {
      const cells = row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length < 5) return null;
      return {
        pack_id: cells[0],
        title: cells[1],
        imported: cells[2],
        task_cards: parseInt(cells[3], 10) || 0,
        refs: parseInt(cells[4], 10) || 0,
        path: cells[5] || cells[4],
      };
    })
    .filter(Boolean);
}

function updateAgentMd(docsDir, { inboxPack, moduleKey }) {
  const agentPath = path.join(docsDir, "AGENT.md");
  let content = ensureAgentSections(fs.readFileSync(agentPath, "utf8"));
  const date = today();

  content = content.replace(/^updated: .+$/m, `updated: ${date}`);

  let inboxPacks = parseInboxTable(content);
  const inboxIdx = inboxPacks.findIndex((p) => p.pack_id === inboxPack.pack_id);
  if (inboxIdx >= 0) inboxPacks[inboxIdx] = inboxPack;
  else inboxPacks.push(inboxPack);

  const inboxRows = inboxPacks
    .map(
      (p) =>
        `| ${p.pack_id} | ${p.title} | ${p.imported} | ${p.task_cards} | ${p.refs} | ${p.path} |`,
    )
    .join("\n");
  content = content.replace(
    /\| pack_id \| title \| imported[\s\S]+?\n\n/,
    `| pack_id | title | imported | task_cards | refs | path |\n|---------|-------|----------|------------|------|------|\n${inboxRows}\n\n`,
  );
  content = content.replace(
    /inbox: \{ packs: \d+ \}/,
    `inbox: { packs: ${inboxPacks.length} }`,
  );

  if (!content.includes(`| ${moduleKey} |`)) {
    content = content.replace(
      /(\| module \| 职责一句话 \| path \|\n\|[-| ]+\|\n)/,
      `$1| ${moduleKey} | 外部归档包关联模块（原文见 inbox，开发载体为 day SPEC） | modules/${moduleKey}.md |\n`,
    );
  }
  fs.writeFileSync(agentPath, content, "utf8");
}

function removePackArtifacts(docsDir, packId) {
  const removed = { specs: [], taskCards: [] };
  const agentPath = path.join(docsDir, "AGENT.md");
  if (!fs.existsSync(agentPath)) return removed;

  const { specs } = parseAgentMd(agentPath);
  specs.forEach((spec) => {
    const full = path.join(docsDir, spec.path);
    if (!fs.existsSync(full)) return;
    if (fs.readFileSync(full, "utf8").includes(`source_pack: ${packId}`)) {
      fs.unlinkSync(full);
      removed.specs.push(spec);
    }
  });

  // Legacy AGENT.md files may still carry 任务卡总览 rows; clean them too.
  const tcs = parseTaskCardTable(fs.readFileSync(agentPath, "utf8"));
  tcs
    .filter((t) => t.pack_id === packId)
    .forEach((tc) => {
      const full = path.join(docsDir, tc.index_path);
      if (fs.existsSync(full)) fs.unlinkSync(full);
      removed.taskCards.push(tc);
    });

  ["taskcards", "refs", "supplements"].forEach((dir) => {
    const p = path.join(docsDir, dir, packId);
    if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
  });

  let content = ensureAgentSections(fs.readFileSync(agentPath, "utf8"));
  const remainSpecs = specs.filter(
    (s) => !removed.specs.some((r) => r.spec_id === s.spec_id),
  );
  const remainTcs = tcs.filter((t) => t.pack_id !== packId);

  const specTotals = { todo: 0, done: 0, deprecated: 0 };
  remainSpecs.forEach((s) => {
    if (specTotals[s.status] !== undefined) specTotals[s.status] += 1;
  });
  const tcTotals = { todo: 0, done: 0, deprecated: 0 };
  remainTcs.forEach((t) => {
    if (tcTotals[t.status] !== undefined) tcTotals[t.status] += 1;
  });

  const specRows = remainSpecs
    .map(
      (s) =>
        `| ${s.spec_id} | ${s.title} | ${s.status} | ${s.module} | ${s.created} | ${s.completed || "-"} | ${s.path} |`,
    )
    .join("\n");
  content = content.replace(
    /\| spec_id \| 标题 \| status[\s\S]+?\n\n/,
    `| spec_id | 标题 | status | module | created | completed | path |\n|---------|------|--------|--------|---------|-----------|------|\n${specRows}\n\n`,
  );
  const tcRows = remainTcs
    .map(
      (t) =>
        `| ${t.tc_id} | ${t.title} | ${t.status} | ${t.pack_id} | ${t.module} | ${t.created} | ${t.completed || "-"} | ${t.task_card_path} | ${t.index_path} |`,
    )
    .join("\n");
  content = content.replace(
    /\| tc_id \| 标题 \| status[\s\S]+?\n\n/,
    `| tc_id | 标题 | status | pack_id | module | created | completed | task_card_path | index_path |\n|-------|------|--------|---------|--------|---------|-----------|----------------|------------|\n${tcRows}\n\n`,
  );
  content = content.replace(
    /totals: \{ todo: \d+, done: \d+, deprecated: \d+ \}/,
    `totals: { todo: ${specTotals.todo}, done: ${specTotals.done}, deprecated: ${specTotals.deprecated} }`,
  );
  content = content.replace(
    /tc_totals: \{ todo: \d+, done: \d+, deprecated: \d+ \}/,
    `tc_totals: { todo: ${tcTotals.todo}, done: ${tcTotals.done}, deprecated: ${tcTotals.deprecated} }`,
  );

  const inboxPacks = parseInboxTable(content).filter(
    (p) => p.pack_id !== packId,
  );
  const inboxRows = inboxPacks
    .map(
      (p) =>
        `| ${p.pack_id} | ${p.title} | ${p.imported} | ${p.task_cards} | ${p.refs} | ${p.path} |`,
    )
    .join("\n");
  content = content.replace(
    /\| pack_id \| title \| imported[\s\S]+?\n\n/,
    `| pack_id | title | imported | task_cards | refs | path |\n|---------|-------|----------|------------|------|------|\n${inboxRows}\n\n`,
  );
  content = content.replace(
    /inbox: \{ packs: \d+ \}/,
    `inbox: { packs: ${inboxPacks.length} }`,
  );
  fs.writeFileSync(agentPath, content, "utf8");
  return removed;
}

function createRefCatalog(docsDir, packId, manifest, inboxDest) {
  const refsDir = path.join(docsDir, "refs", packId);
  fs.mkdirSync(refsDir, { recursive: true });
  const catalog = new Map();

  manifest.nodes
    .filter(
      (n) =>
        n.document_type === "detailed_spec" ||
        n.document_type === "implementation_plan",
    )
    .forEach((node) => {
      const typeShort =
        node.document_type === "detailed_spec" ? "detail" : "plan";
      const refId = `REF-${typeShort}-${slugify(node.title)}`;
      const resolved = resolveNodeFilePath(inboxDest, node);
      const inboxRel = resolved
        ? path.relative(docsDir, resolved).replace(/\\/g, "/")
        : node.path.replace(/^tree\//, `inbox/${packId}/tree/`);
      const title = node.title.replace(
        /^(Detail Spec|Implementation Plan):\s*/i,
        "",
      );
      const relPath = `refs/${packId}/${refId}.md`;
      fs.writeFileSync(
        path.join(docsDir, relPath),
        buildRefIndex({
          refId,
          docType: node.document_type,
          packId,
          sourceNodeId: node.id,
          sourceInboxPath: inboxRel,
          title,
        }),
        "utf8",
      );
      catalog.set(node.id, relPath);
    });
  return catalog;
}

function ensureModuleStub(docsDir, moduleKey) {
  const modulePath = path.join(docsDir, "modules", `${moduleKey}.md`);
  if (fs.existsSync(modulePath)) return;
  fs.mkdirSync(path.dirname(modulePath), { recursive: true });
  const date = today();
  fs.writeFileSync(
    modulePath,
    `---
doc_type: module
module: ${moduleKey}
title: ${moduleKey} 模块
updated: ${date}
implemented_specs: []
---

# ${moduleKey} 模块

## 模块职责

- 外部归档包（inbox）关联的本仓库落点与接口追踪；开发载体为日期目录下的 day SPEC。

## 变更历史

| 日期 | 变更摘要 |
|------|----------|
| ${date} | ingest 自动创建（archive-only） |
`,
    "utf8",
  );
}

function ingestDelveMind(inputPath, options = {}) {
  const docsDir = path.resolve(
    options.docsDir || path.join(process.cwd(), "docs", "agent"),
  );
  const moduleKey = options.module || "imported";
  const force = Boolean(options.force);
  const date = today();

  if (!fs.existsSync(path.join(docsDir, "AGENT.md"))) {
    throw new Error(
      `AGENT.md not found in ${docsDir}. Run agent-docs init first.`,
    );
  }

  const tempRoot = path.join(docsDir, "inbox", `.tmp-${process.pid}`);
  const packageRoot = materializePackage(path.resolve(inputPath), tempRoot);
  const manifest = readPackageManifest(packageRoot);
  const packId = makePackId(manifest);
  const inboxDest = path.join(docsDir, "inbox", packId);
  if (fs.existsSync(inboxDest))
    fs.rmSync(inboxDest, { recursive: true, force: true });
  fs.renameSync(tempRoot, inboxDest);

  if (force) removePackArtifacts(docsDir, packId);

  const byId = buildNodeMaps(manifest);
  const root = byId.get(manifest.root_node_id);
  const packTitle = root?.title || packId;
  const refCatalog = createRefCatalog(docsDir, packId, manifest, inboxDest);

  ensureModuleStub(docsDir, moduleKey);
  fs.mkdirSync(path.join(docsDir, "supplements", packId), {
    recursive: true,
  });

  const taskCardCount = manifest.nodes.filter(
    (n) => n.document_type === "task_card",
  ).length;

  updateAgentMd(docsDir, {
    inboxPack: {
      pack_id: packId,
      title: packTitle,
      imported: date,
      task_cards: taskCardCount,
      refs: refCatalog.size,
      path: `inbox/${packId}/`,
    },
    moduleKey,
  });

  return {
    packId,
    packTitle,
    inboxPath: inboxDest,
    taskCardCount,
    refCount: refCatalog.size,
  };
}

function formatIngestReport(result) {
  const lines = [
    `📦 DelveMind ingest（archive-only）: ${result.packId}`,
    `   title: ${result.packTitle}`,
    `   inbox: ${result.inboxPath}`,
    `   archived task_cards: ${result.taskCardCount}（仅归档计数，不建索引桩）`,
    `   refs: ${result.refCount}`,
    "",
    "架构：inbox(原文归档) + refs/(参照指针) + supplements/(开放问题补充)。",
    "taskcard 机制已废弃：ingest 不再创建 taskcards/ 索引与任务卡总览行。",
    "下一步：",
    "  1. 从归档原文提取开放决策，逐条向用户确认后写入 supplements/ 并登记开放问题总览",
    "  2. 需要开发的内容建 day SPEC（docs/agent/<今天>/todo/SPEC-*.md）并登记功能规格总览",
  ];
  return lines.join("\n");
}

module.exports = {
  ingestDelveMind,
  formatIngestReport,
  slugify,
  makePackId,
  removePackArtifacts,
};
