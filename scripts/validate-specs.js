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
      frontmatter[key] = value === 'null' ? null : value;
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
  validateDocs,
  formatReport,
};

if (require.main === module) {
  runCli();
}
