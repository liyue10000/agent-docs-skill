'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { parseAgentMd } = require('../scripts/validate-specs');

const MAX_PATH_LEN = 200;

function today() {
  return new Date().toISOString().slice(0, 10);
}

function decodeZipNameFixed(name) {
  try {
    return Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    return name;
  }
}

function stripHtmlComments(content) {
  return content.replace(/<!--[\s\S]*?-->/g, '').trim();
}

function slugify(text) {
  return text
    .replace(/^Detail Spec:\s*/i, '')
    .replace(/^Task Card:\s*/i, '')
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'spec';
}

function extractSection(content, heading) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^##\\s+${escaped}\\s*$`, 'm').exec(content);
  if (!match) return '';
  const bodyStart = content.indexOf('\n', match.index);
  const rest = content.slice(bodyStart + 1);
  const next = rest.search(/^##\s+/m);
  return (next === -1 ? rest : rest.slice(0, next)).trim();
}

function extractStepsFromSection(section) {
  const lines = section.split('\n');
  const steps = [];
  lines.forEach((line) => {
    const numbered = line.match(/^\s*(\d+)\.\s+(.+)$/);
    if (numbered) steps.push(`${numbered[1]}. ${numbered[2].trim()}`);
    const action = line.match(/^\*\*动作\s*\d+\*\*[：:]\s*(.+)$/);
    if (action) steps.push(`${steps.length + 1}. ${action[1].trim()}`);
  });
  if (steps.length === 0 && section) {
    const sentences = section.split(/[。\n]/).map((s) => s.trim()).filter((s) => s.length > 20);
    sentences.slice(0, 3).forEach((s, i) => steps.push(`${i + 1}. ${s}`));
  }
  while (steps.length < 2) {
    steps.push(`${steps.length + 1}. 按 DelveMind 原任务卡实施步骤执行并记录结果`);
  }
  return steps.slice(0, 6);
}

function extractCloseoutCriteria(content) {
  const section = extractSection(content, 'Closeout 记录');
  const rows = [...section.matchAll(/\|\s*[^|]+\|\s*[^|]+\|\s*`?pending_acceptance`?\s*\|\s*([^|]+)\|/g)];
  if (rows.length > 0) {
    return rows.map((m) => m[1].replace(/<br>/g, '；').trim()).join('；');
  }
  return '对照 DelveMind 原任务卡 Closeout 矩阵逐项验收';
}

function extractFilesFromScope(content) {
  const section = extractSection(content, '修改范围与接口契约');
  const paths = [...section.matchAll(/`SEMANTIC_PATH:([^`]+)`/g)].map((m) => m[1]);
  if (paths.length > 0) return paths.map((p) => `\`src/${p}\``).join('、');
  return '待从 DelveMind 原卡「修改范围」映射到仓库实际路径';
}

function buildTaskCardFields(taskContent, index, prevTaskId) {
  const titleMatch = taskContent.match(/^#\s+Task Card:\s*(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : `任务 ${index}`;
  const roleSection = extractSection(taskContent, '任务卡状态与角色');
  const contextSection = extractSection(taskContent, '继承上下文');
  const stepsSection = extractSection(taskContent, '实施步骤与验证');
  const steps = extractStepsFromSection(stepsSection);

  return {
    title,
    目标: `完成 DelveMind 任务卡：${title}`,
    输入: contextSection
      ? contextSection.split('\n').find((l) => l.trim() && !l.startsWith('|') && !l.startsWith('*'))?.slice(0, 200)
        || '继承上下文见 inbox 原任务卡'
      : 'DelveMind 父计划与详细设计规格',
    输出: extractCloseoutCriteria(taskContent).slice(0, 300) || '可验证的代码或配置产物',
    涉及文件: extractFilesFromScope(taskContent),
    依赖: index === 1 ? '无' : `TASK-${String(index - 1).padStart(2, '0')}`,
    执行步骤: steps.join('\n'),
    完成标准: extractCloseoutCriteria(taskContent).slice(0, 400) || `任务「${title}」验收项全部满足`,
    验证命令: roleSection.includes('mvn test')
      ? 'mvn test -Dtest=*ComplianceTest'
      : 'npm test 或按原卡 Closeout 指定命令执行',
  };
}

function buildNodeMaps(manifest) {
  const byId = new Map();
  manifest.nodes.forEach((node) => byId.set(node.id, { ...node, children: node.children_ids || [] }));
  return byId;
}

function collectDescendants(nodeId, byId, filterType = null) {
  const result = [];
  const queue = [...(byId.get(nodeId)?.children || [])];
  const seen = new Set();
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (!node) continue;
    if (!filterType || node.document_type === filterType) result.push(node);
    queue.push(...(node.children || []));
  }
  return result;
}

function readPackageManifest(packageRoot) {
  const manifestPath = path.join(packageRoot, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`manifest.json not found in ${packageRoot}`);
  }
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function resolveNodeFilePath(packageRoot, node) {
  const direct = path.join(packageRoot, node.path);
  if (fs.existsSync(direct)) return direct;
  const base = path.basename(node.path);
  return findFileByBasename(path.join(packageRoot, 'tree'), base);
}

function findFileByBasename(dir, basename) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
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
  const exported = (manifest.exported_at || '').slice(0, 10).replace(/-/g, '');
  const shortId = (manifest.root_node_id || 'pack').slice(0, 8);
  return `DM-${exported || today().replace(/-/g, '')}-${shortId}`;
}

function materializePackage(inputPath, inboxDest) {
  const stat = fs.statSync(inputPath);
  if (stat.isDirectory()) {
    fs.mkdirSync(inboxDest, { recursive: true });
    fs.cpSync(inputPath, inboxDest, { recursive: true });
    return inboxDest;
  }
  if (!inputPath.endsWith('.zip')) {
    throw new Error(`Unsupported input: ${inputPath} (expected .zip or directory)`);
  }
  const { execSync } = require('child_process');
  fs.mkdirSync(inboxDest, { recursive: true });
  const scriptPath = path.join(os.tmpdir(), `agent-docs-unzip-${process.pid}.py`);
  const pythonScript = `import zipfile
from pathlib import Path
zpath = ${JSON.stringify(path.resolve(inputPath))}
dest = Path(${JSON.stringify(inboxDest)})
dest.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(zpath) as z:
    for i, info in enumerate(z.infolist()):
        raw = info.filename
        try:
            name = raw.encode('cp437').decode('utf-8')
        except Exception:
            name = raw
        target = dest / name
        if info.is_dir() or raw.endswith('/'):
            target.mkdir(parents=True, exist_ok=True)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        if len(str(target)) > ${MAX_PATH_LEN}:
            leaf = Path(name).name
            short = f"{Path(leaf).stem[:40]}__{i}{Path(leaf).suffix}"
            target = target.parent / short
        with z.open(info) as src, open(target, 'wb') as dst:
            dst.write(src.read())
`;
  fs.writeFileSync(scriptPath, pythonScript, 'utf8');
  try {
    execSync(`python3 ${JSON.stringify(scriptPath)}`, { stdio: 'pipe' });
  } finally {
    fs.unlinkSync(scriptPath);
  }
  return inboxDest;
}

function nextSpecId(docsDir, date) {
  const agentPath = path.join(docsDir, 'AGENT.md');
  let max = 0;
  if (fs.existsSync(agentPath)) {
    const { specs } = parseAgentMd(agentPath);
    const prefix = `SPEC-${date.replace(/-/g, '')}-`;
    specs.forEach((s) => {
      if (s.spec_id.startsWith(prefix)) {
        const n = parseInt(s.spec_id.slice(prefix.length), 10);
        if (!Number.isNaN(n)) max = Math.max(max, n);
      }
    });
  }
  return `SPEC-${date.replace(/-/g, '')}-${String(max + 1).padStart(2, '0')}`;
}

function findExistingBySourceNode(docsDir, sourceNodeId) {
  const agentPath = path.join(docsDir, 'AGENT.md');
  if (!fs.existsSync(agentPath)) return null;
  const { specs } = parseAgentMd(agentPath);
  for (const spec of specs) {
    const full = path.join(docsDir, spec.path);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf8');
    if (content.includes(`source_node_id: ${sourceNodeId}`)) return spec;
  }
  return null;
}

function ensureModuleStub(docsDir, moduleKey) {
  const modulePath = path.join(docsDir, 'modules', `${moduleKey}.md`);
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

- 由 DelveMind ingest 自动创建的占位模块，请在首次开发前补充职责说明。

## 公共接口 / 契约

\`\`\`ts
// 待补充
\`\`\`

## 变更历史

| 日期 | spec_id | 变更摘要 |
|------|---------|----------|
| ${date} | - | ingest 自动创建模块占位 |
`,
    'utf8',
  );
}

function buildSpecMarkdown({
  specId,
  title,
  module,
  date,
  sourcePack,
  sourceNodeId,
  detailBody,
  taskCards,
}) {
  const cleanBody = stripHtmlComments(detailBody);
  const design = cleanBody.replace(/^#\s+Detail Spec:[^\n]*\n+/m, '').trim();
  const acceptance = extractSection(cleanBody, '验收与测试契约') || '按 DelveMind 详细设计规格验收';

  const taskBlocks = taskCards.map((task, i) => {
    const idx = i + 1;
    const raw = task._filePath && fs.existsSync(task._filePath)
      ? fs.readFileSync(task._filePath, 'utf8')
      : '';
    const fields = buildTaskCardFields(raw, idx);
    return `### TASK-${String(idx).padStart(2, '0')}: ${fields.title}

- **目标**：${fields.目标}
- **输入**：${fields.输入}
- **输出**：${fields.输出}
- **涉及文件**：${fields.涉及文件}
- **依赖**：${fields.依赖}
- **执行步骤**：
${fields.执行步骤.split('\n').map((s) => (s.match(/^\d+\./) ? `  ${s}` : `  ${s}`)).join('\n')}
- **完成标准**：${fields.完成标准}
- **验证命令**：\`${fields.验证命令}\``;
  }).join('\n\n');

  const kebab = slugify(title);

  return `---
spec_id: ${specId}
title: ${title}
status: todo
module: ${module}
created: ${date}
completed: null
deprecated_reason: null
related: []
plan_ready: false
source: delvemind
source_pack: ${sourcePack}
source_node_id: ${sourceNodeId}
---

# ${title}

## 目标 / 背景

由 DelveMind 原子包摄入。原始详细设计见 \`inbox/${sourcePack}/\`。

## 需求规格（验收标准）

> 勾选前必须通过 COMPLETION-GATE；本 spec 由 ingest 生成，请先核对任务卡字段再设 plan_ready。

- [ ] 按 DelveMind 详细设计完成实现
- [ ] 原子任务卡字段已人工核对并可 preflight
- [ ] 验收与测试契约满足

## 全量实现设计

${design}

## 原子任务卡

> ingest 自动生成，\`plan_ready\` 默认为 false。核对并补全字段后设为 true，再运行 preflight。

${taskBlocks}

## 涉及文件清单

| 文件路径 | 操作 | 说明 |
|----------|------|------|
| 待映射 | 创建/修改 | 从 DelveMind 任务卡「修改范围」映射 |

## 测试要求

- [ ] 按原 Detail Spec 验收与测试契约执行

## 变更记录

| 日期 | spec_id | 变更内容 |
|------|---------|----------|
| ${date} | ${specId} | DelveMind ingest 创建 |
`;
}

function parseInboxTable(content) {
  const match = content.match(/\| pack_id \| title \| imported[\s\S]+?\n\n/);
  if (!match) return [];
  return match[0]
    .split('\n')
    .slice(2)
    .filter((row) => row.trim().startsWith('|') && !row.includes('---'))
    .map((row) => {
      const cells = row.split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length < 5) return null;
      return {
        pack_id: cells[0],
        title: cells[1],
        imported: cells[2],
        specs: parseInt(cells[3], 10) || 0,
        path: cells[4],
      };
    })
    .filter(Boolean);
}

function updateAgentMd(docsDir, { newSpecs, inboxPack, moduleKey }) {
  const agentPath = path.join(docsDir, 'AGENT.md');
  let content = fs.readFileSync(agentPath, 'utf8');
  const date = today();

  if (!content.includes('## 来源包（Inbox）')) {
    content = content.replace(
      /(## 状态总览[\s\S]+?\n\n)(## 模块文档清单)/,
      `$1## 来源包（Inbox）\n\n> DelveMind 等外部原子包索引。AI 只读本表，**禁止扫描 inbox/** 目录树。\n\n| pack_id | title | imported | specs | path |\n|---------|-------|----------|-------|------|\n\n$2`,
    );
  }
  if (!content.match(/^inbox:/m)) {
    content = content.replace(
      /(totals: \{ todo: \d+, done: \d+, deprecated: \d+ \}\n)/,
      `$1inbox: { packs: 0 }\n`,
    );
  }

  const { specs: existingSpecs } = parseAgentMd(agentPath);
  const allSpecs = [...existingSpecs];
  newSpecs.forEach((s) => {
    const idx = allSpecs.findIndex((e) => e.spec_id === s.spec_id);
    if (idx >= 0) allSpecs[idx] = s;
    else allSpecs.push(s);
  });

  const totals = { todo: 0, done: 0, deprecated: 0 };
  allSpecs.forEach((s) => {
    if (totals[s.status] !== undefined) totals[s.status] += 1;
  });

  content = content.replace(/^updated: .+$/m, `updated: ${date}`);
  content = content.replace(
    /totals: \{ todo: \d+, done: \d+, deprecated: \d+ \}/,
    `totals: { todo: ${totals.todo}, done: ${totals.done}, deprecated: ${totals.deprecated} }`,
  );

  const specRows = allSpecs
    .map(
      (s) =>
        `| ${s.spec_id} | ${s.title} | ${s.status} | ${s.module} | ${s.created} | ${s.completed || '-'} | ${s.path} |`,
    )
    .join('\n');
  content = content.replace(
    /\| spec_id \| 标题 \| status[\s\S]+?\n\n/,
    `| spec_id | 标题 | status | module | created | completed | path |\n|---------|------|--------|--------|---------|-----------|------|\n${specRows}\n\n`,
  );

  let inboxPacks = parseInboxTable(content);
  const inboxIdx = inboxPacks.findIndex((p) => p.pack_id === inboxPack.pack_id);
  if (inboxIdx >= 0) inboxPacks[inboxIdx] = inboxPack;
  else inboxPacks.push(inboxPack);

  const inboxRows = inboxPacks
    .map((p) => `| ${p.pack_id} | ${p.title} | ${p.imported} | ${p.specs} | ${p.path} |`)
    .join('\n');
  content = content.replace(
    /\| pack_id \| title \| imported[\s\S]+?\n\n/,
    `| pack_id | title | imported | specs | path |\n|---------|-------|----------|-------|------|\n${inboxRows}\n\n`,
  );

  if (content.includes('inbox:')) {
    content = content.replace(/inbox: \{ packs: \d+ \}/, `inbox: { packs: ${inboxPacks.length} }`);
  }

  if (!content.includes(`| ${moduleKey} |`)) {
    content = content.replace(
      /(\| module \| 职责一句话 \| path \|\n\|[-| ]+\|\n)/,
      `$1| ${moduleKey} | DelveMind 摄入的待开发功能 | modules/${moduleKey}.md |\n`,
    );
  }

  fs.writeFileSync(agentPath, content, 'utf8');
}

function ingestDelveMind(inputPath, options = {}) {
  const docsDir = path.resolve(options.docsDir || path.join(process.cwd(), 'docs', 'agent'));
  const moduleKey = options.module || 'imported';
  const force = Boolean(options.force);
  const date = today();

  if (!fs.existsSync(path.join(docsDir, 'AGENT.md'))) {
    throw new Error(`AGENT.md not found in ${docsDir}. Run agent-docs init first.`);
  }

  const tempRoot = path.join(docsDir, 'inbox', `.tmp-${process.pid}`);
  const packageRoot = materializePackage(path.resolve(inputPath), tempRoot);
  const manifest = readPackageManifest(packageRoot);
  const packId = makePackId(manifest);
  const inboxDest = path.join(docsDir, 'inbox', packId);
  if (fs.existsSync(inboxDest)) fs.rmSync(inboxDest, { recursive: true, force: true });
  fs.renameSync(tempRoot, inboxDest);

  const byId = buildNodeMaps(manifest);
  const root = byId.get(manifest.root_node_id);
  const packTitle = root?.title || packId;

  ensureModuleStub(docsDir, moduleKey);
  fs.mkdirSync(path.join(docsDir, date, 'todo'), { recursive: true });

  const detailedSpecs = manifest.nodes.filter((n) => n.document_type === 'detailed_spec');
  const created = [];
  const skipped = [];

  detailedSpecs.forEach((specNode) => {
    if (!force) {
      const existing = findExistingBySourceNode(docsDir, specNode.id);
      if (existing) {
        skipped.push({ spec_id: existing.spec_id, source_node_id: specNode.id });
        return;
      }
    }

    const specId = nextSpecId(docsDir, date);
    const title = specNode.title.replace(/^Detail Spec:\s*/i, '').trim();
    const kebab = slugify(title);
    const relPath = `${date}/todo/${specId}-${kebab}.md`;

    const detailPath = resolveNodeFilePath(inboxDest, specNode);
    const detailBody = detailPath ? fs.readFileSync(detailPath, 'utf8') : '';

    const taskNodes = collectDescendants(specNode.id, byId, 'task_card');
    taskNodes.forEach((t) => {
      t._filePath = resolveNodeFilePath(inboxDest, t);
    });

    const markdown = buildSpecMarkdown({
      specId,
      title,
      module: moduleKey,
      date,
      sourcePack: packId,
      sourceNodeId: specNode.id,
      detailBody,
      taskCards: taskNodes,
    });

    fs.writeFileSync(path.join(docsDir, relPath), markdown, 'utf8');

    const specRow = {
      spec_id: specId,
      title,
      status: 'todo',
      module: moduleKey,
      created: date,
      completed: null,
      path: relPath,
    };
    created.push(specRow);
    updateAgentMd(docsDir, {
      newSpecs: [specRow],
      inboxPack: {
        pack_id: packId,
        title: packTitle,
        imported: date,
        specs: created.length + skipped.length,
        path: `inbox/${packId}/`,
      },
      moduleKey,
    });
  });

  if (created.length > 0) {
    updateAgentMd(docsDir, {
      newSpecs: [],
      inboxPack: {
        pack_id: packId,
        title: packTitle,
        imported: date,
        specs: created.length,
        path: `inbox/${packId}/`,
      },
      moduleKey,
    });
  }

  return {
    packId,
    packTitle,
    inboxPath: inboxDest,
    created,
    skipped,
    detailedSpecCount: detailedSpecs.length,
  };
}

function formatIngestReport(result) {
  const lines = [
    `📦 DelveMind ingest: ${result.packId}`,
    `   title: ${result.packTitle}`,
    `   inbox: ${result.inboxPath}`,
    `   detailed_specs: ${result.detailedSpecCount}`,
    `   created: ${result.created.length}`,
    `   skipped: ${result.skipped.length}`,
    '',
  ];
  result.created.forEach((s) => lines.push(`  + ${s.spec_id} → ${s.path}`));
  result.skipped.forEach((s) => lines.push(`  ~ skip ${s.spec_id} (${s.source_node_id})`));
  lines.push('');
  lines.push('下一步：核对各 spec 原子任务卡 → plan_ready=true → npm run spec:preflight -- <spec-id>');
  return lines.join('\n');
}

module.exports = {
  ingestDelveMind,
  formatIngestReport,
  decodeZipNameFixed,
  slugify,
  buildTaskCardFields,
  makePackId,
};
