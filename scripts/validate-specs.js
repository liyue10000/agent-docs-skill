"use strict";

const fs = require("fs");
const path = require("path");
const {
  parseTaskCardTable: parseTaskCardTableFromLib,
} = require("../lib/docs-tables");
const {
  parseOpenQuestionTable,
  parseSupplementFrontmatter,
  expandImpactsTc,
  buildSupplementMap,
} = require("../lib/sync-supplements");

/**
 * Validate docs/agent/ three-way consistency:
 * 1. frontmatter.status vs directory (todo/done/deprecated)
 * 2. file path vs registry path column (AGENT.md for todo, DONE.md for done/deprecated)
 * 3. registry status vs frontmatter.status
 *
 * Split registry (2026-11-03): AGENT.md holds todo only; DONE.md holds done/deprecated.
 */

class ValidationError {
  constructor(specId, type, message) {
    this.specId = specId;
    this.type = type;
    this.message = message;
  }
}

function resolveDocsDir(cliArgs = process.argv.slice(2)) {
  const idx = cliArgs.indexOf("--docs-dir");
  if (idx >= 0 && cliArgs[idx + 1]) {
    return path.resolve(cliArgs[idx + 1]);
  }
  if (process.env.AGENT_DOCS_DIR) {
    return path.resolve(process.env.AGENT_DOCS_DIR);
  }
  return path.join(process.cwd(), "docs", "agent");
}

function parseFrontmatterBlock(content) {
  const match = content.match(/^---\n([\s\S]+?)\n---/);
  if (!match) return null;

  const frontmatter = {};
  match[1].split("\n").forEach((line) => {
    const m = line.match(/^(\w+):\s*(.+)$/);
    if (!m) return;
    const [, key, value] = m;
    if (value.startsWith("{")) {
      const genericMatch = value.match(/\{\s*([^}]+)\s*\}/);
      if (genericMatch) {
        const obj = {};
        genericMatch[1].split(",").forEach((pair) => {
          const [k, v] = pair.split(":").map((s) => s.trim());
          if (!k || v === undefined) return;
          obj[k] = Number.isNaN(parseInt(v, 10)) ? v : parseInt(v, 10);
        });
        frontmatter[key] = obj;
      }
    } else {
      if (value === "null") frontmatter[key] = null;
      else if (value === "true") frontmatter[key] = true;
      else if (value === "false") frontmatter[key] = false;
      else frontmatter[key] = value;
    }
  });
  return frontmatter;
}

function parseSpecTable(content, sourceLabel) {
  const tableMatch = content.match(/\| spec_id \| 标题 \| status[\s\S]+?\n\n/);
  if (!tableMatch) {
    if (content.includes("| spec_id |")) {
      return [];
    }
    if (content.includes("## 任务卡总览")) {
      return [];
    }
    throw new Error(`${sourceLabel} 功能规格总览表解析失败`);
  }

  const rows = tableMatch[0]
    .split("\n")
    .slice(2)
    .filter((row) => row.trim().startsWith("|") && !row.includes("---"));

  return rows
    .map((row) => {
      const cells = row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length < 7) return null;
      return {
        spec_id: cells[0],
        title: cells[1],
        status: cells[2],
        module: cells[3],
        created: cells[4],
        completed: cells[5] === "-" ? null : cells[5],
        path: cells[6],
      };
    })
    .filter(Boolean);
}

function parseAgentMd(agentMdPath) {
  const content = fs.readFileSync(agentMdPath, "utf-8");
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    throw new Error("AGENT.md frontmatter 解析失败");
  }
  return { frontmatter, specs: parseSpecTable(content, "AGENT.md") };
}

function parseDoneMd(doneMdPath) {
  if (!fs.existsSync(doneMdPath)) {
    return { frontmatter: null, specs: [], exists: false };
  }
  const content = fs.readFileSync(doneMdPath, "utf-8");
  const frontmatter = parseFrontmatterBlock(content);
  return {
    frontmatter,
    specs: parseSpecTable(content, "DONE.md"),
    exists: true,
  };
}

function parseTaskCardTable(content) {
  return parseTaskCardTableFromLib(content);
}

function parseDevLines(content) {
  const sectionMatch = content.match(
    /## 开发线总览[^\n]*\n[\s\S]*?(?=\n## |\n*$)/,
  );
  if (!sectionMatch) return [];
  return sectionMatch[0]
    .split("\n")
    .filter(
      (row) =>
        row.trim().startsWith("|") &&
        !row.includes("---") &&
        !row.includes("| 线 |"),
    )
    .map((row) => {
      const cells = row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length < 2) return null;
      return { line: cells[0], status: cells[1] };
    })
    .filter(Boolean);
}

function parseSpecFrontmatter(specPath) {
  const content = fs.readFileSync(specPath, "utf-8");
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    throw new Error(`Spec frontmatter 解析失败: ${specPath}`);
  }
  return frontmatter;
}

function statusFromPath(relPath) {
  if (relPath.includes("/todo/")) return "todo";
  if (relPath.includes("/done/")) return "done";
  if (relPath.includes("/deprecated/")) return "deprecated";
  return "unknown";
}

const TASK_FIELDS = [
  "目标",
  "输入",
  "输出",
  "涉及文件",
  "依赖",
  "执行步骤",
  "完成标准",
  "验证命令",
];

function extractSection(content, heading) {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^##\\s+${escapedHeading}\\s*$`, "m").exec(content);
  if (!match) return null;
  const bodyStart = content.indexOf("\n", match.index);
  if (bodyStart === -1) return "";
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
    const valueEnd =
      index + 1 < matches.length ? matches[index + 1].index : body.length;
    const continuation = body.slice(valueStart, valueEnd).trim();
    fields[match[1].trim()] = [match[2].trim(), continuation]
      .filter(Boolean)
      .join("\n")
      .trim();
  });

  return fields;
}

function parseAtomicTaskCards(content) {
  const section = extractSection(content, "原子任务卡");
  if (section === null) return [];

  const headingPattern = /^###\s+(TASK-\d+):\s*(.+)$/gm;
  const matches = [...section.matchAll(headingPattern)];
  return matches.map((match, index) => {
    const bodyStart = match.index + match[0].length;
    const bodyEnd =
      index + 1 < matches.length ? matches[index + 1].index : section.length;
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
  if (!value || value.trim() === "无") return [];
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function validateDependencyGraph(specId, tasks, errors) {
  const taskIds = new Set(tasks.map((task) => task.id));
  const dependencies = new Map();

  tasks.forEach((task) => {
    const deps = parseDependencies(task.fields["依赖"]);
    dependencies.set(task.id, deps);
    deps.forEach((dependency) => {
      if (!taskIds.has(dependency)) {
        errors.push(
          new ValidationError(
            `${specId}/${task.id}`,
            "UNKNOWN_DEPENDENCY",
            `任务依赖不存在: ${dependency}`,
          ),
        );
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
        const cycle = [...trail.slice(cycleStart), taskId].join(" -> ");
        errors.push(
          new ValidationError(
            specId,
            "CYCLIC_DEPENDENCY",
            `任务依赖存在环: ${cycle}`,
          ),
        );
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
  if (specId.startsWith("TC-")) {
    return validateTcPreflight(docsDir, specId);
  }
  const errors = [];
  const agentMdPath = path.join(docsDir, "AGENT.md");
  const agentContent = fs.readFileSync(agentMdPath, "utf8");
  const { specs } = parseAgentMd(agentMdPath);
  const spec = specs.find((entry) => entry.spec_id === specId);

  if (!spec) {
    errors.push(
      new ValidationError(
        specId,
        "SPEC_NOT_FOUND",
        `AGENT.md 中不存在 spec: ${specId}`,
      ),
    );
    return { specId, specPath: null, tasks: [], errors, docsDir };
  }
  if (spec.status !== "todo") {
    errors.push(
      new ValidationError(
        specId,
        "SPEC_NOT_TODO",
        `只有 todo spec 可以开工，当前状态: ${spec.status}`,
      ),
    );
  }

  const openQuestions = parseOpenQuestionTable(agentContent);
  const blockingQuestions = openQuestions.filter(
    (row) =>
      row.status === "open" &&
      (row.impacts_tc.includes(specId) || row.question.includes(specId)),
  );
  if (blockingQuestions.length) {
    errors.push(
      new ValidationError(
        specId,
        "SUP_OPEN_BLOCKS_SPEC",
        `存在未确认的开放问题（open 禁止开工）: ${blockingQuestions
          .map((row) => row.sup_id)
          .join(", ")}`,
      ),
    );
  }

  const specPath = path.join(docsDir, spec.path);
  if (!fs.existsSync(specPath)) {
    errors.push(
      new ValidationError(
        specId,
        "FILE_NOT_FOUND",
        `spec 文件不存在: ${spec.path}`,
      ),
    );
    return { specId, specPath, tasks: [], errors, docsDir };
  }

  const content = fs.readFileSync(specPath, "utf8");
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    errors.push(
      new ValidationError(
        specId,
        "PARSE_ERROR",
        `Spec frontmatter 解析失败: ${spec.path}`,
      ),
    );
    return { specId, specPath, tasks: [], errors, docsDir };
  }
  if (frontmatter.plan_ready !== true) {
    errors.push(
      new ValidationError(
        specId,
        "PLAN_NOT_READY",
        "frontmatter.plan_ready 必须为 true",
      ),
    );
  }
  if (frontmatter.status !== "todo") {
    errors.push(
      new ValidationError(
        specId,
        "SPEC_FRONTMATTER_NOT_TODO",
        `spec frontmatter.status 必须为 todo，当前状态: ${frontmatter.status || "缺失"}`,
      ),
    );
  }

  const section = extractSection(content, "原子任务卡");
  const tasks = parseAtomicTaskCards(content);
  if (section === null) {
    errors.push(
      new ValidationError(
        specId,
        "TASK_SECTION_MISSING",
        "缺少“## 原子任务卡”章节",
      ),
    );
  } else if (tasks.length === 0) {
    errors.push(
      new ValidationError(
        specId,
        "TASKS_MISSING",
        "原子任务卡章节至少需要一张 TASK-NN 卡片",
      ),
    );
  }

  const seenIds = new Set();
  tasks.forEach((task) => {
    if (seenIds.has(task.id)) {
      errors.push(
        new ValidationError(
          `${specId}/${task.id}`,
          "DUPLICATE_TASK_ID",
          `任务 ID 重复: ${task.id}`,
        ),
      );
    }
    seenIds.add(task.id);

    TASK_FIELDS.forEach((field) => {
      if (isPlaceholder(task.fields[field])) {
        errors.push(
          new ValidationError(
            `${specId}/${task.id}`,
            "TASK_FIELD_INVALID",
            `任务字段缺失、为空或仍是占位符: ${field}`,
          ),
        );
      }
    });

    const stepCount =
      (task.fields["执行步骤"] || "").match(/^\s*\d+\.\s+.+$/gm)?.length || 0;
    if (stepCount < 2) {
      errors.push(
        new ValidationError(
          `${specId}/${task.id}`,
          "TASK_NOT_ATOMIC",
          "执行步骤至少需要两个明确的编号步骤",
        ),
      );
    }
  });

  validateDependencyGraph(specId, tasks, errors);
  return { specId, specPath, tasks, errors, docsDir };
}

function validateTcPreflight(docsDir, tcId) {
  const errors = [];
  const agentContent = fs.readFileSync(path.join(docsDir, "AGENT.md"), "utf8");
  const taskCards = parseTaskCardTable(agentContent);
  const tc = taskCards.find((entry) => entry.tc_id === tcId);

  if (!tc) {
    errors.push(
      new ValidationError(
        tcId,
        "TC_NOT_FOUND",
        `AGENT.md 任务卡总览中不存在: ${tcId}`,
      ),
    );
    return { specId: tcId, specPath: null, tasks: [], errors, docsDir };
  }
  if (tc.status !== "todo") {
    errors.push(
      new ValidationError(
        tcId,
        "TC_NOT_TODO",
        `只有 todo 任务卡可以开工，当前: ${tc.status}`,
      ),
    );
  }

  const indexPath = path.join(docsDir, tc.index_path);
  if (!fs.existsSync(indexPath)) {
    errors.push(
      new ValidationError(
        tcId,
        "FILE_NOT_FOUND",
        `索引文件不存在: ${tc.index_path}`,
      ),
    );
    return { specId: tcId, specPath: indexPath, tasks: [], errors, docsDir };
  }

  const tcSource = path.join(docsDir, tc.task_card_path);
  if (!fs.existsSync(tcSource)) {
    errors.push(
      new ValidationError(
        tcId,
        "TC_SOURCE_MISSING",
        `Task Card 原文不存在: ${tc.task_card_path}`,
      ),
    );
  }

  const content = fs.readFileSync(indexPath, "utf8");
  const frontmatter = parseFrontmatterBlock(content);
  if (!frontmatter) {
    errors.push(
      new ValidationError(
        tcId,
        "PARSE_ERROR",
        "任务卡索引 frontmatter 解析失败",
      ),
    );
    return { specId: tcId, specPath: indexPath, tasks: [], errors, docsDir };
  }
  if (frontmatter.plan_ready !== true) {
    errors.push(
      new ValidationError(
        tcId,
        "PLAN_NOT_READY",
        "frontmatter.plan_ready 必须为 true（完成架构落点本地化后）",
      ),
    );
  }

  const archSection = extractSection(content, "架构落点（本地化，编码前填写）");
  if (
    !archSection ||
    !/\|\s*[^|]+\s*\|\s*[^|]+\s*\|\s*[^|]+\s*\|/.test(
      archSection.replace(/\|[-| ]+\|/, ""),
    )
  ) {
    errors.push(
      new ValidationError(
        tcId,
        "ARCH_NOT_LOCALIZED",
        "架构落点表至少填写一行本仓库路径映射",
      ),
    );
  }

  const verify = extractSection(content, "验证命令");
  if (!verify || isPlaceholder(verify.replace(/`/g, ""))) {
    errors.push(
      new ValidationError(
        tcId,
        "VERIFY_COMMAND_INVALID",
        "验证命令未本地化或仍是占位符",
      ),
    );
  }

  const { byTc } = buildSupplementMap(docsDir);
  const openSupplements = (byTc.get(tcId) || []).filter(
    (entry) => entry.status === "open",
  );
  if (openSupplements.length) {
    errors.push(
      new ValidationError(
        tcId,
        "SUP_OPEN_BLOCKS_TC",
        `仍有开放问题未确认: ${openSupplements.map((e) => e.sup_id).join(", ")}`,
      ),
    );
  }
  const confirmed = extractConfirmedSupplementIds(content);
  (byTc.get(tcId) || []).forEach((entry) => {
    if (entry.status !== "open" && !confirmed.includes(entry.sup_id)) {
      errors.push(
        new ValidationError(
          tcId,
          "SUP_TC_SYNC_MISSING",
          `任务卡索引未回写开放问题补充 ${entry.sup_id}，请运行: agent-docs sync-supplements`,
        ),
      );
    }
  });

  return { specId: tcId, specPath: indexPath, tasks: [], errors, docsDir };
}

function extractConfirmedSupplementIds(indexContent) {
  const section = extractSection(indexContent, "开放问题补充（已确认）");
  if (!section) return [];
  return [...section.matchAll(/\|\s*(SUP-\d{8}-\d+)\s*\|/g)].map((m) => m[1]);
}

function validateOpenQuestions(docsDir, taskCards, errors) {
  const agentPath = path.join(docsDir, "AGENT.md");
  const agentContent = fs.readFileSync(agentPath, "utf8");
  const agentFm = parseFrontmatterBlock(agentContent);
  const rows = parseOpenQuestionTable(agentContent);

  if (!agentContent.includes("## 开放问题总览") && rows.length === 0) {
    return rows;
  }

  const totals = { open: 0, resolved: 0, deferred: 0, waived: 0 };
  rows.forEach((row) => {
    if (totals[row.status] !== undefined) totals[row.status] += 1;

    const supPath = path.join(docsDir, row.supplement_path);
    if (!fs.existsSync(supPath)) {
      errors.push(
        new ValidationError(
          row.sup_id,
          "SUP_FILE_NOT_FOUND",
          `补充文档不存在: ${row.supplement_path}`,
        ),
      );
      return;
    }

    const supFm = parseSupplementFrontmatter(fs.readFileSync(supPath, "utf8"));
    if (!supFm || supFm.sup_id !== row.sup_id) {
      errors.push(
        new ValidationError(
          row.sup_id,
          "SUP_ID_MISMATCH",
          "AGENT 表与 supplement frontmatter sup_id 不一致",
        ),
      );
    }
    if (supFm && supFm.status !== row.status) {
      errors.push(
        new ValidationError(
          row.sup_id,
          "SUP_STATUS_MISMATCH",
          `AGENT 表 status=${row.status}, supplement frontmatter=${supFm.status}`,
        ),
      );
    }

    const agentImpacts = expandImpactsTc(
      row.impacts_tc,
      taskCards,
      row.pack_id,
    );
    const fileImpacts = supFm?.impacts_tc || [];
    if (fileImpacts.length && agentImpacts.length) {
      const missingInFile = agentImpacts.filter(
        (id) => !fileImpacts.includes(id),
      );
      const missingInAgent = fileImpacts.filter(
        (id) => !agentImpacts.includes(id),
      );
      if (missingInFile.length || missingInAgent.length) {
        errors.push(
          new ValidationError(
            row.sup_id,
            "SUP_IMPACTS_MISMATCH",
            `AGENT impacts_tc 与 supplement frontmatter impacts_tc 不一致（AGENT 缺: ${missingInFile.join(", ") || "无"}；SUP 缺: ${missingInAgent.join(", ") || "无"}）`,
          ),
        );
      }
    }

    const impacts = fileImpacts.length ? fileImpacts : agentImpacts;
    impacts.forEach((tcId) => {
      const tc = taskCards.find((entry) => entry.tc_id === tcId);
      if (!tc) {
        errors.push(
          new ValidationError(
            row.sup_id,
            "SUP_TC_NOT_FOUND",
            `impacts_tc 指向不存在的任务卡: ${tcId}`,
          ),
        );
        return;
      }
      const indexPath = path.join(docsDir, tc.index_path);
      if (!fs.existsSync(indexPath)) return;
      const indexContent = fs.readFileSync(indexPath, "utf8");
      const confirmed = extractConfirmedSupplementIds(indexContent);
      if (!confirmed.includes(row.sup_id)) {
        errors.push(
          new ValidationError(
            tcId,
            "SUP_TC_SYNC_MISSING",
            `任务卡索引未回写开放问题补充 ${row.sup_id}，请运行: agent-docs sync-supplements ${row.sup_id}`,
          ),
        );
      }
    });
  });

  if (agentFm?.oq_totals) {
    Object.keys(totals).forEach((key) => {
      if (agentFm.oq_totals[key] !== totals[key]) {
        errors.push(
          new ValidationError(
            "AGENT.md",
            "OQ_TOTALS_MISMATCH",
            `oq_totals.${key}=${agentFm.oq_totals[key]}，实际开放问题表计数=${totals[key]}`,
          ),
        );
      }
    });
  }

  return rows;
}

function validateTaskCards(docsDir, errors) {
  const agentMdPath = path.join(docsDir, "AGENT.md");
  const content = fs.readFileSync(agentMdPath, "utf8");
  const taskCards = parseTaskCardTable(content);

  taskCards.forEach((tc) => {
    const indexPath = path.join(docsDir, tc.index_path);
    if (!fs.existsSync(indexPath)) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "FILE_NOT_FOUND",
          `索引路径不存在: ${tc.index_path}`,
        ),
      );
      return;
    }
    const fm = parseFrontmatterBlock(fs.readFileSync(indexPath, "utf8"));
    if (fm && fm.tc_id !== tc.tc_id) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "TC_ID_MISMATCH",
          `AGENT 表与索引 frontmatter tc_id 不一致`,
        ),
      );
    }
    if (fm && fm.status !== tc.status) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "STATUS_MISMATCH",
          `AGENT 表 status=${tc.status}, frontmatter=${fm.status}`,
        ),
      );
    }
    const pathStatus = statusFromPath(tc.index_path);
    if (pathStatus !== tc.status) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "PATH_STATUS_MISMATCH",
          `索引路径 status=${pathStatus}, 表=${tc.status}`,
        ),
      );
    }
    const expectedPrefix = `taskcards/${tc.pack_id}/${tc.status}/${tc.tc_id}`;
    if (!tc.index_path.startsWith(expectedPrefix)) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "TC_PATH_FORMAT_INVALID",
          `索引路径应以 "${expectedPrefix}" 开头，实际 "${tc.index_path}"`,
        ),
      );
    }
    if (
      fm &&
      fm.status === "deprecated" &&
      (!fm.deprecated_reason || fm.deprecated_reason === "null")
    ) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "DEPRECATED_REASON_MISSING",
          "deprecated 任务卡必须填写 deprecated_reason",
        ),
      );
    }
    if (
      fm &&
      fm.status === "done" &&
      (!fm.completed || fm.completed === "null")
    ) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "COMPLETED_DATE_MISSING",
          "done 任务卡必须填写 completed 日期",
        ),
      );
    }
    if (fm && fm.status === "todo" && fm.completed && fm.completed !== "null") {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "TODO_HAS_COMPLETED",
          "todo 任务卡 completed 应为 null",
        ),
      );
    }
    const tcSource = path.join(docsDir, tc.task_card_path);
    if (!fs.existsSync(tcSource)) {
      errors.push(
        new ValidationError(
          tc.tc_id,
          "TC_SOURCE_MISSING",
          `Task Card 原文缺失: ${tc.task_card_path}`,
        ),
      );
    }
  });
  return taskCards;
}

function formatPreflightReport(result) {
  const lines = [
    `🚦 开工前检查: ${result.specId}`,
    `✓ 解析原子任务卡: ${result.tasks.length} 张`,
    "",
  ];

  if (result.errors.length === 0) {
    lines.push("✅ 计划已就绪，可以按任务依赖顺序开始执行。");
  } else {
    lines.push(`❌ 计划未就绪: ${result.errors.length} 个错误`);
    lines.push("");
    result.errors.forEach((error) => {
      lines.push(`  [${error.specId}] ${error.type}`);
      lines.push(`    ${error.message}`);
    });
    lines.push("");
    lines.push(
      "修复全部错误并将 plan_ready 设为 true 后，重新运行 preflight。",
    );
  }

  return lines.join("\n");
}

function validateDocs(docsDir) {
  const errors = [];
  const agentMdPath = path.join(docsDir, "AGENT.md");
  const doneMdPath = path.join(docsDir, "DONE.md");

  if (!fs.existsSync(agentMdPath)) {
    throw new Error(`AGENT.md not found: ${agentMdPath}`);
  }

  const { frontmatter, specs: agentSpecs } = parseAgentMd(agentMdPath);
  const doneMd = parseDoneMd(doneMdPath);
  const devLines = parseDevLines(fs.readFileSync(agentMdPath, "utf8"));
  const taskCards = validateTaskCards(docsDir, errors);
  const openQuestions = validateOpenQuestions(docsDir, taskCards, errors);

  // Split registry: AGENT.md = todo only; DONE.md = done/deprecated only.
  agentSpecs.forEach((spec) => {
    if (spec.status !== "todo") {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "AGENT_DONE_ROW",
          `AGENT.md 只登记 todo，但存在 status="${spec.status}" 行；请移入 DONE.md`,
        ),
      );
    }
  });
  doneMd.specs.forEach((spec) => {
    if (spec.status === "todo") {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "DONE_TODO_ROW",
          `DONE.md 只归档 done/deprecated，但存在 status="todo" 行；请留在 AGENT.md`,
        ),
      );
    }
  });

  const specs = [...agentSpecs, ...doneMd.specs];
  const seen = new Set();
  specs.forEach((spec) => {
    const key = `${spec.spec_id}|${spec.path}`;
    if (seen.has(key)) {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "SPEC_ROW_DUPLICATE",
          `AGENT.md/DONE.md 中存在完全相同的登记行: ${spec.spec_id} @ ${spec.path}`,
        ),
      );
      return;
    }
    seen.add(key);
  });

  specs.forEach((spec) => {
    const specPath = path.join(docsDir, spec.path);

    if (!fs.existsSync(specPath)) {
      const source = spec.status === "todo" ? "AGENT.md" : "DONE.md";
      errors.push(
        new ValidationError(
          spec.spec_id,
          "FILE_NOT_FOUND",
          `${source} 中记录的路径不存在: ${spec.path}`,
        ),
      );
      return;
    }

    let specFrontmatter;
    try {
      specFrontmatter = parseSpecFrontmatter(specPath);
    } catch (err) {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "PARSE_ERROR",
          `Spec frontmatter 解析失败: ${err.message}`,
        ),
      );
      return;
    }

    if (specFrontmatter.spec_id !== spec.spec_id) {
      const source = spec.status === "todo" ? "AGENT.md" : "DONE.md";
      errors.push(
        new ValidationError(
          spec.spec_id,
          "SPEC_ID_MISMATCH",
          `${source} 中 spec_id="${spec.spec_id}", 文件 frontmatter 中为 "${specFrontmatter.spec_id}"`,
        ),
      );
    }

    if (specFrontmatter.status !== spec.status) {
      const source = spec.status === "todo" ? "AGENT.md" : "DONE.md";
      errors.push(
        new ValidationError(
          spec.spec_id,
          "STATUS_MISMATCH",
          `${source} 表中 status="${spec.status}", spec frontmatter 中为 "${specFrontmatter.status}"`,
        ),
      );
    }

    const pathStatus = statusFromPath(spec.path);
    if (pathStatus !== spec.status) {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "PATH_STATUS_MISMATCH",
          `文件路径显示 status="${pathStatus}", 但登记表中为 "${spec.status}"`,
        ),
      );
    }

    const expectedPrefix = `${spec.created}/${spec.status}/${spec.spec_id}`;
    if (!spec.path.startsWith(expectedPrefix)) {
      errors.push(
        new ValidationError(
          spec.spec_id,
          "PATH_FORMAT_INVALID",
          `路径格式错误，期望以 "${expectedPrefix}" 开头，实际为 "${spec.path}"`,
        ),
      );
    }
  });

  return {
    frontmatter,
    specs,
    agentSpecs,
    doneSpecs: doneMd.specs,
    doneExists: doneMd.exists,
    devLines,
    taskCards,
    openQuestions,
    errors,
    docsDir,
  };
}

function formatReport(result) {
  const lines = [];
  lines.push(`🔍 验证: ${result.docsDir}`);
  lines.push(
    `✓ 功能规格: ${(result.specs || []).length} 个（AGENT todo ${(result.agentSpecs || []).length} + DONE ${(result.doneSpecs || []).length}）`,
  );
  if (result.doneExists === false) {
    lines.push("  note: DONE.md 尚未创建（done/deprecated 应迁入 DONE.md）");
  }
  if (result.devLines && result.devLines.length) {
    lines.push(`✓ 开发线: ${result.devLines.length} 条`);
  }
  if ((result.taskCards || []).length) {
    lines.push(`✓ 任务卡(历史): ${result.taskCards.length} 张`);
  }
  lines.push(`  totals: ${JSON.stringify(result.frontmatter.totals || {})}`);
  if (result.frontmatter.tc_totals) {
    lines.push(`  tc_totals: ${JSON.stringify(result.frontmatter.tc_totals)}`);
  }
  if (result.frontmatter.oq_totals) {
    lines.push(`  oq_totals: ${JSON.stringify(result.frontmatter.oq_totals)}`);
  }
  if (result.openQuestions) {
    lines.push(`✓ 开放问题: ${result.openQuestions.length} 项`);
  }
  lines.push("");
  lines.push(`📊 验证完成: ${result.errors.length} 个错误`);
  lines.push("");

  if (result.errors.length === 0) {
    lines.push("✅ 所有检查通过！文档状态一致。");
  } else {
    lines.push("❌ 发现不一致项：");
    lines.push("");
    result.errors.forEach((err) => {
      lines.push(`  [${err.specId}] ${err.type}`);
      lines.push(`    ${err.message}`);
      lines.push("");
    });
    lines.push("💡 修复建议：");
    lines.push("  1. 检查 spec 文件的 frontmatter.status 字段");
    lines.push("  2. 确保文件在正确的目录下（todo/done/deprecated）");
    lines.push("  3. todo 行只写 AGENT.md；done/deprecated 行只写 DONE.md");
    lines.push(
      "  4. 三者必须保持一致：frontmatter.status、文件路径、登记表（AGENT.md/DONE.md）",
    );
    lines.push(
      "  5. 开放问题确认后运行 agent-docs sync-supplements，确保受影响 Task Card 索引已回写",
    );
  }
  return lines.join("\n");
}

function runCli() {
  try {
    const docsDir = resolveDocsDir();
    const result = validateDocs(docsDir);
    console.log(formatReport(result));
    process.exit(result.errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error("❌ 验证脚本执行失败:", error.message);
    process.exit(1);
  }
}

module.exports = {
  ValidationError,
  resolveDocsDir,
  parseAgentMd,
  parseDoneMd,
  parseSpecTable,
  parseDevLines,
  parseTaskCardTable,
  parseSpecFrontmatter,
  parseAtomicTaskCards,
  validatePreflight,
  validateTcPreflight,
  formatPreflightReport,
  validateDocs,
  formatReport,
};

if (require.main === module) {
  runCli();
}
