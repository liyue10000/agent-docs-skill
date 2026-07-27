'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Validate docs/agent/ three-way consistency:
 * 1. frontmatter.status vs directory (todo/done/deprecated)
 * 2. file path vs AGENT.md path column
 * 3. AGENT.md status vs frontmatter.status
 */

class ValidationError {
  constructor(specId, type, message) {
    this.specId = specId;
    this.type = type;
    this.message = message;
  }
}

function resolveDocsDir(cliArgs = process.argv.slice(2)) {
  const idx = cliArgs.indexOf('--docs-dir');
  if (idx >= 0 && cliArgs[idx + 1]) {
    return path.resolve(cliArgs[idx + 1]);
  }
  if (process.env.AGENT_DOCS_DIR) {
    return path.resolve(process.env.AGENT_DOCS_DIR);
  }
  return path.join(process.cwd(), 'docs', 'agent');
}

function parseFrontmatterBlock(content) {
  const match = content.match(/^---\n([\s\S]+?)\n---/);
  if (!match) return null;

  const frontmatter = {};
  match[1].split('\n').forEach((line) => {
    const m = line.match(/^(\w+):\s*(.+)$/);
    if (!m) return;
    const [, key, value] = m;
    if (value.startsWith('{')) {
      const totalsMatch = value.match(
        /\{\s*todo:\s*(\d+),\s*done:\s*(\d+),\s*deprecated:\s*(\d+)\s*\}/,
      );
      if (totalsMatch) {
        frontmatter[key] = {
          todo: parseInt(totalsMatch[1], 10),
          done: parseInt(totalsMatch[2], 10),
          deprecated: parseInt(totalsMatch[3], 10),
        };
      }
    } else {
      if (value === 'null') frontmatter[key] = null;
      else if (value === 'true') frontmatter[key] = true;
      else if (value === 'false') frontmatter[key] = false;
      else frontmatter[key] = value;
    }
  });
  return frontmatter;
}

function parseAgentMd(agentMdPath) {
  const content = fs.readFileSync(agentMdPath, 'utf-8');
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    throw new Error('AGENT.md frontmatter 解析失败');
  }

  const tableMatch = content.match(/\| spec_id \| 标题 \| status[\s\S]+?\n\n/);
  if (!tableMatch) {
    // Empty table is OK for fresh init
    if (content.includes('| spec_id |')) {
      return { frontmatter, specs: [] };
    }
    throw new Error('AGENT.md 状态总览表解析失败');
  }

  const rows = tableMatch[0]
    .split('\n')
    .slice(2)
    .filter((row) => row.trim().startsWith('|') && !row.includes('---'));

  const specs = rows
    .map((row) => {
      const cells = row.split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length < 7) return null;
      return {
        spec_id: cells[0],
        title: cells[1],
        status: cells[2],
        module: cells[3],
        created: cells[4],
        completed: cells[5] === '-' ? null : cells[5],
        path: cells[6],
      };
    })
    .filter(Boolean);

  return { frontmatter, specs };
}

function parseSpecFrontmatter(specPath) {
  const content = fs.readFileSync(specPath, 'utf-8');
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    throw new Error(`Spec frontmatter 解析失败: ${specPath}`);
  }
  return frontmatter;
}

function statusFromPath(relPath) {
  if (relPath.includes('/todo/')) return 'todo';
  if (relPath.includes('/done/')) return 'done';
  if (relPath.includes('/deprecated/')) return 'deprecated';
  return 'unknown';
}

const TASK_FIELDS = [
  '目标',
  '输入',
  '输出',
  '涉及文件',
  '依赖',
  '执行步骤',
  '完成标准',
  '验证命令',
];

function extractSection(content, heading) {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^##\\s+${escapedHeading}\\s*$`, 'm').exec(content);
  if (!match) return null;
  const bodyStart = content.indexOf('\n', match.index);
  if (bodyStart === -1) return '';
  const rest = content.slice(bodyStart + 1);
  const nextHeading = rest.search(/^##\s+/m);
  return nextHeading === -1 ? rest : rest.slice(0, nextHeading);
}

function parseTaskFields(body) {
  const fields = {};
  const fieldPattern = /^- \*\*([^*]+)\*\*[：:]\s*(.*)$/gm;
  const matches = [...body.matchAll(fieldPattern)];

  matches.forEach((match, index) => {
    const valueStart = match.index + match[0].length;
    const valueEnd = index + 1 < matches.length ? matches[index + 1].index : body.length;
    const continuation = body.slice(valueStart, valueEnd).trim();
    fields[match[1].trim()] = [match[2].trim(), continuation]
      .filter(Boolean)
      .join('\n')
      .trim();
  });

  return fields;
}

function parseAtomicTaskCards(content) {
  const section = extractSection(content, '原子任务卡');
  if (section === null) return [];

  const headingPattern = /^###\s+(TASK-\d+):\s*(.+)$/gm;
  const matches = [...section.matchAll(headingPattern)];
  return matches.map((match, index) => {
    const bodyStart = match.index + match[0].length;
    const bodyEnd = index + 1 < matches.length ? matches[index + 1].index : section.length;
    return {
      id: match[1],
      title: match[2].trim(),
      fields: parseTaskFields(section.slice(bodyStart, bodyEnd)),
    };
  });
}

function isPlaceholder(value) {
  return !value || /<[^>]+>|\b(?:TODO|TBD)\b/i.test(value);
}

function parseDependencies(value) {
  if (!value || value.trim() === '无') return [];
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function validateDependencyGraph(specId, tasks, errors) {
  const taskIds = new Set(tasks.map((task) => task.id));
  const dependencies = new Map();

  tasks.forEach((task) => {
    const deps = parseDependencies(task.fields['依赖']);
    dependencies.set(task.id, deps);
    deps.forEach((dependency) => {
      if (!taskIds.has(dependency)) {
        errors.push(new ValidationError(
          `${specId}/${task.id}`,
          'UNKNOWN_DEPENDENCY',
          `任务依赖不存在: ${dependency}`,
        ));
      }
    });
  });

  const visiting = new Set();
  const visited = new Set();
  let cycleReported = false;

  function visit(taskId, trail) {
    if (visiting.has(taskId)) {
      if (!cycleReported) {
        const cycleStart = trail.indexOf(taskId);
        const cycle = [...trail.slice(cycleStart), taskId].join(' -> ');
        errors.push(new ValidationError(specId, 'CYCLIC_DEPENDENCY', `任务依赖存在环: ${cycle}`));
        cycleReported = true;
      }
      return;
    }
    if (visited.has(taskId)) return;

    visiting.add(taskId);
    for (const dependency of dependencies.get(taskId) || []) {
      if (taskIds.has(dependency)) visit(dependency, [...trail, taskId]);
    }
    visiting.delete(taskId);
    visited.add(taskId);
  }

  tasks.forEach((task) => visit(task.id, []));
}

function validatePreflight(docsDir, specId) {
  const errors = [];
  const agentMdPath = path.join(docsDir, 'AGENT.md');
  const { specs } = parseAgentMd(agentMdPath);
  const spec = specs.find((entry) => entry.spec_id === specId);

  if (!spec) {
    errors.push(new ValidationError(specId, 'SPEC_NOT_FOUND', `AGENT.md 中不存在 spec: ${specId}`));
    return { specId, specPath: null, tasks: [], errors, docsDir };
  }
  if (spec.status !== 'todo') {
    errors.push(new ValidationError(specId, 'SPEC_NOT_TODO', `只有 todo spec 可以开工，当前状态: ${spec.status}`));
  }

  const specPath = path.join(docsDir, spec.path);
  if (!fs.existsSync(specPath)) {
    errors.push(new ValidationError(specId, 'FILE_NOT_FOUND', `spec 文件不存在: ${spec.path}`));
    return { specId, specPath, tasks: [], errors, docsDir };
  }

  const content = fs.readFileSync(specPath, 'utf8');
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    errors.push(new ValidationError(specId, 'PARSE_ERROR', `Spec frontmatter 解析失败: ${spec.path}`));
    return { specId, specPath, tasks: [], errors, docsDir };
  }
  if (frontmatter.plan_ready !== true) {
    errors.push(new ValidationError(specId, 'PLAN_NOT_READY', 'frontmatter.plan_ready 必须为 true'));
  }
  if (frontmatter.status !== 'todo') {
    errors.push(new ValidationError(
      specId,
      'SPEC_FRONTMATTER_NOT_TODO',
      `spec frontmatter.status 必须为 todo，当前状态: ${frontmatter.status || '缺失'}`,
    ));
  }

  const section = extractSection(content, '原子任务卡');
  const tasks = parseAtomicTaskCards(content);
  if (section === null) {
    errors.push(new ValidationError(specId, 'TASK_SECTION_MISSING', '缺少“## 原子任务卡”章节'));
  } else if (tasks.length === 0) {
    errors.push(new ValidationError(specId, 'TASKS_MISSING', '原子任务卡章节至少需要一张 TASK-NN 卡片'));
  }

  const seenIds = new Set();
  tasks.forEach((task) => {
    if (seenIds.has(task.id)) {
      errors.push(new ValidationError(`${specId}/${task.id}`, 'DUPLICATE_TASK_ID', `任务 ID 重复: ${task.id}`));
    }
    seenIds.add(task.id);

    TASK_FIELDS.forEach((field) => {
      if (isPlaceholder(task.fields[field])) {
        errors.push(new ValidationError(
          `${specId}/${task.id}`,
          'TASK_FIELD_INVALID',
          `任务字段缺失、为空或仍是占位符: ${field}`,
        ));
      }
    });

    const stepCount = (task.fields['执行步骤'] || '').match(/^\s*\d+\.\s+.+$/gm)?.length || 0;
    if (stepCount < 2) {
      errors.push(new ValidationError(
        `${specId}/${task.id}`,
        'TASK_NOT_ATOMIC',
        '执行步骤至少需要两个明确的编号步骤',
      ));
    }
  });

  validateDependencyGraph(specId, tasks, errors);
  return { specId, specPath, tasks, errors, docsDir };
}

function formatPreflightReport(result) {
  const lines = [
    `🚦 开工前检查: ${result.specId}`,
    `✓ 解析原子任务卡: ${result.tasks.length} 张`,
    '',
  ];

  if (result.errors.length === 0) {
    lines.push('✅ 计划已就绪，可以按任务依赖顺序开始执行。');
  } else {
    lines.push(`❌ 计划未就绪: ${result.errors.length} 个错误`);
    lines.push('');
    result.errors.forEach((error) => {
      lines.push(`  [${error.specId}] ${error.type}`);
      lines.push(`    ${error.message}`);
    });
    lines.push('');
    lines.push('修复全部错误并将 plan_ready 设为 true 后，重新运行 preflight。');
  }

  return lines.join('\n');
}

function validateDocs(docsDir) {
  const errors = [];
  const agentMdPath = path.join(docsDir, 'AGENT.md');

  if (!fs.existsSync(agentMdPath)) {
    throw new Error(`AGENT.md not found: ${agentMdPath}`);
  }

  const { frontmatter, specs } = parseAgentMd(agentMdPath);

  specs.forEach((spec) => {
    const specPath = path.join(docsDir, spec.path);

    if (!fs.existsSync(specPath)) {
      errors.push(new ValidationError(
        spec.spec_id,
        'FILE_NOT_FOUND',
        `AGENT.md 中记录的路径不存在: ${spec.path}`,
      ));
      return;
    }

    let specFrontmatter;
    try {
      specFrontmatter = parseSpecFrontmatter(specPath);
    } catch (err) {
      errors.push(new ValidationError(
        spec.spec_id,
        'PARSE_ERROR',
        `Spec frontmatter 解析失败: ${err.message}`,
      ));
      return;
    }

    if (specFrontmatter.spec_id !== spec.spec_id) {
      errors.push(new ValidationError(
        spec.spec_id,
        'SPEC_ID_MISMATCH',
        `AGENT.md 中 spec_id="${spec.spec_id}", 文件 frontmatter 中为 "${specFrontmatter.spec_id}"`,
      ));
    }

    if (specFrontmatter.status !== spec.status) {
      errors.push(new ValidationError(
        spec.spec_id,
        'STATUS_MISMATCH',
        `AGENT.md 表中 status="${spec.status}", spec frontmatter 中为 "${specFrontmatter.status}"`,
      ));
    }

    const pathStatus = statusFromPath(spec.path);
    if (pathStatus !== spec.status) {
      errors.push(new ValidationError(
        spec.spec_id,
        'PATH_STATUS_MISMATCH',
        `文件路径显示 status="${pathStatus}", 但 AGENT.md 表中为 "${spec.status}"`,
      ));
    }

    const expectedPrefix = `${spec.created}/${spec.status}/${spec.spec_id}`;
    if (!spec.path.startsWith(expectedPrefix)) {
      errors.push(new ValidationError(
        spec.spec_id,
        'PATH_FORMAT_INVALID',
        `路径格式错误，期望以 "${expectedPrefix}" 开头，实际为 "${spec.path}"`,
      ));
    }
  });

  return { frontmatter, specs, errors, docsDir };
}

function formatReport(result) {
  const lines = [];
  lines.push(`🔍 验证: ${result.docsDir}`);
  lines.push(`✓ 解析 AGENT.md: ${result.specs.length} 个 spec`);
  lines.push(`  totals: ${JSON.stringify(result.frontmatter.totals || {})}`);
  lines.push('');
  lines.push(`📊 验证完成: ${result.specs.length} 个 spec, ${result.errors.length} 个错误`);
  lines.push('');

  if (result.errors.length === 0) {
    lines.push('✅ 所有检查通过！文档状态一致。');
  } else {
    lines.push('❌ 发现不一致项：');
    lines.push('');
    result.errors.forEach((err) => {
      lines.push(`  [${err.specId}] ${err.type}`);
      lines.push(`    ${err.message}`);
      lines.push('');
    });
    lines.push('💡 修复建议：');
    lines.push('  1. 检查 spec 文件的 frontmatter.status 字段');
    lines.push('  2. 确保文件在正确的目录下（todo/done/deprecated）');
    lines.push('  3. 更新 AGENT.md 状态总览表中的对应行');
    lines.push('  4. 三者必须保持一致：frontmatter.status、文件路径、AGENT.md 表');
  }
  return lines.join('\n');
}

function runCli() {
  try {
    const docsDir = resolveDocsDir();
    const result = validateDocs(docsDir);
    console.log(formatReport(result));
    process.exit(result.errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error('❌ 验证脚本执行失败:', error.message);
    process.exit(1);
  }
}

module.exports = {
  ValidationError,
  resolveDocsDir,
  parseAgentMd,
  parseSpecFrontmatter,
  parseAtomicTaskCards,
  validatePreflight,
  formatPreflightReport,
  validateDocs,
  formatReport,
};

if (require.main === module) {
  runCli();
}
