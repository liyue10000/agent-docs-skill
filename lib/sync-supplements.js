"use strict";

const fs = require("fs");
const path = require("path");
const { parseTaskCardTable } = require("./docs-tables");

const SECTION_TITLE = "## 开放问题补充（已确认）";
const SECTION_NOTE =
  "> 由 `agent-docs sync-supplements` 与 AGENT 开放问题总览同步维护。";

function parseOpenQuestionTable(content) {
  const tableMatch = content.match(/\| sup_id \| decision_ids[\s\S]+?\n\n/);
  if (!tableMatch) return [];
  return tableMatch[0]
    .split("\n")
    .slice(2)
    .filter((row) => row.trim().startsWith("|") && !row.includes("---"))
    .map((row) => {
      const cells = row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length < 8) return null;
      return {
        sup_id: cells[0],
        decision_ids: cells[1],
        question: cells[2],
        status: cells[3],
        pack_id: cells[4],
        decided: cells[5] === "-" ? null : cells[5],
        supplement_path: cells[6],
        impacts_tc: cells[7],
      };
    })
    .filter(Boolean);
}

function parseSupplementFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]+?)\n---/);
  if (!match) return null;
  const block = match[1];
  const fm = {};
  let currentList = null;

  block.split("\n").forEach((line) => {
    const listItem = line.match(/^\s+-\s+(.+)$/);
    if (listItem && currentList) {
      fm[currentList].push(listItem[1].trim());
      return;
    }
    const scalar = line.match(/^(\w+):\s*(.*)$/);
    if (!scalar) return;
    const [, key, raw] = scalar;
    if (raw === "") {
      fm[key] = [];
      currentList = key;
      return;
    }
    currentList = null;
    if (raw === "null") fm[key] = null;
    else if (raw === "true") fm[key] = true;
    else if (raw === "false") fm[key] = false;
    else fm[key] = raw.replace(/^"|"$/g, "");
  });
  return fm;
}

function tcNumber(tcId) {
  const match = tcId.match(/TC-\d{8}-(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

function expandImpactsTc(cell, taskCards, packId) {
  const text = (cell || "").trim();
  if (!text || text === "-") return [];

  const packTcs = taskCards
    .filter((tc) => tc.pack_id === packId)
    .sort((a, b) => (tcNumber(a.tc_id) || 0) - (tcNumber(b.tc_id) || 0));

  const rangeMatch = text.match(/TC-(\d+)\s*~\s*TC-(\d+)/i);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);
    return packTcs
      .filter((tc) => {
        const n = tcNumber(tc.tc_id);
        return n !== null && n >= start && n <= end;
      })
      .map((tc) => tc.tc_id);
  }

  const ids = [];
  if (text.includes(",") || text.includes("，")) {
    text
      .split(/[,，]+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((part) => {
        const full = part.match(/^(TC-\d{8}-\d+)$/i);
        if (full) {
          ids.push(full[1]);
          return;
        }
        const short = part.match(/^TC-(\d+)$/i) || part.match(/^(\d+)$/);
        if (short) {
          const n = parseInt(short[1], 10);
          const found = packTcs.find((tc) => tcNumber(tc.tc_id) === n);
          if (found) ids.push(found.tc_id);
        }
      });
    return [...new Set(ids)];
  }

  text
    .split(/[,，\s]+/)
    .filter(Boolean)
    .forEach((part) => {
      if (/^TC-\d{8}-\d+/.test(part)) {
        ids.push(part);
        return;
      }
      const short = part.match(/^TC-(\d+)$/i);
      if (short) {
        const n = parseInt(short[1], 10);
        const found = packTcs.find((tc) => tcNumber(tc.tc_id) === n);
        if (found) ids.push(found.tc_id);
      }
    });
  return [...new Set(ids)];
}

function buildSupplementMap(docsDir) {
  const agentPath = path.join(docsDir, "AGENT.md");
  if (!fs.existsSync(agentPath))
    return { rows: [], taskCards: [], byTc: new Map() };

  const agentContent = fs.readFileSync(agentPath, "utf8");
  const taskCards = parseTaskCardTable(agentContent);
  const rows = parseOpenQuestionTable(agentContent);
  const byTc = new Map();

  rows.forEach((row) => {
    const supPath = path.join(docsDir, row.supplement_path);
    let userDecision = row.question;
    if (fs.existsSync(supPath)) {
      const fm = parseSupplementFrontmatter(fs.readFileSync(supPath, "utf8"));
      if (fm?.user_decision) userDecision = fm.user_decision;
    }

    const fromAgent = expandImpactsTc(row.impacts_tc, taskCards, row.pack_id);
    const fromFile = fs.existsSync(supPath)
      ? parseSupplementFrontmatter(fs.readFileSync(supPath, "utf8"))
          ?.impacts_tc || []
      : [];
    const impacts = fromFile.length ? fromFile : fromAgent;

    const entry = {
      ...row,
      impacts_tc_ids: impacts,
      user_decision: userDecision,
    };

    impacts.forEach((tcId) => {
      if (!byTc.has(tcId)) byTc.set(tcId, []);
      byTc.get(tcId).push(entry);
    });
  });

  return { rows, taskCards, byTc };
}

function renderSupplementSection(entries) {
  if (!entries.length) {
    return `${SECTION_TITLE}\n\n${SECTION_NOTE}\n\n| sup_id | status | supplement_path | 对本 TC 的执行结论 |\n|--------|--------|-----------------|-------------------|\n| — | — | — | 暂无 |\n`;
  }

  const rows = entries.map((entry) => {
    const conclusion = (entry.user_decision || "")
      .replace(/\|/g, "\\|")
      .replace(/\n/g, " ");
    return `| ${entry.sup_id} | ${entry.status} | \`${entry.supplement_path}\` | ${conclusion} |`;
  });

  return `${SECTION_TITLE}\n\n${SECTION_NOTE}\n\n| sup_id | status | supplement_path | 对本 TC 的执行结论 |\n|--------|--------|-----------------|-------------------|\n${rows.join("\n")}\n`;
}

function upsertSection(content, sectionMarkdown) {
  const sectionBody = sectionMarkdown.trimEnd();
  const re = /## 开放问题补充（已确认）[\s\S]*?(?=\n## |\n*$)/;
  if (re.test(content)) {
    return content.replace(re, `${sectionBody}\n`);
  }
  const anchor = "## 参照物（仅 Task Card 模糊时读取）";
  if (content.includes(anchor)) {
    return content.replace(anchor, `${sectionBody}\n\n${anchor}`);
  }
  const changelog = "## 变更记录";
  if (content.includes(changelog)) {
    return content.replace(changelog, `${sectionBody}\n\n${changelog}`);
  }
  return `${content.trimEnd()}\n\n${sectionBody}\n`;
}

function appendChangelog(content, date, tcId, message) {
  const line = `| ${date} | ${tcId} | ${message} |`;
  if (content.includes(line)) return content;
  const marker = "## 变更记录";
  const idx = content.indexOf(marker);
  if (idx === -1) return content;
  const after = content.indexOf("\n", content.indexOf("|------|", idx));
  if (after === -1) return content;
  return `${content.slice(0, after + 1)}${line}\n${content.slice(after + 1)}`;
}

function syncSupplements(docsDir, options = {}) {
  const { supId = null, date = new Date().toISOString().slice(0, 10) } =
    options;
  const { rows, taskCards, byTc } = buildSupplementMap(docsDir);
  const targetRows = supId ? rows.filter((row) => row.sup_id === supId) : rows;

  if (supId && targetRows.length === 0) {
    throw new Error(`开放问题总览中不存在: ${supId}`);
  }

  const updated = [];
  const touchedTc = new Set();

  targetRows.forEach((row) => {
    const impacts =
      row.impacts_tc_ids ||
      expandImpactsTc(row.impacts_tc, taskCards, row.pack_id);
    impacts.forEach((tcId) => touchedTc.add(tcId));
  });

  if (!supId) {
    byTc.forEach((_entries, tcId) => touchedTc.add(tcId));
  }

  taskCards.forEach((tc) => {
    if (!touchedTc.has(tc.tc_id)) return;
    const indexPath = path.join(docsDir, tc.index_path);
    if (!fs.existsSync(indexPath)) return;

    const entries = byTc.get(tc.tc_id) || [];
    let content = fs.readFileSync(indexPath, "utf8");
    content = upsertSection(content, renderSupplementSection(entries));
    const supIds = entries.map((e) => e.sup_id).join(", ") || "—";
    content = appendChangelog(
      content,
      date,
      tc.tc_id,
      `sync-supplements 回写开放问题补充：${supIds}`,
    );
    fs.writeFileSync(indexPath, content, "utf8");
    updated.push(tc.tc_id);
  });

  return {
    updated,
    rows: targetRows.length ? targetRows : rows,
    touchedTc: [...touchedTc],
  };
}

module.exports = {
  parseOpenQuestionTable,
  parseSupplementFrontmatter,
  expandImpactsTc,
  buildSupplementMap,
  renderSupplementSection,
  syncSupplements,
};
