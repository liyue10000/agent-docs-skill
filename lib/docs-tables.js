"use strict";

function parseTaskCardTable(content) {
  const tableMatch = content.match(/\| tc_id \| 标题 \| status[\s\S]+?\n\n/);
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
      if (cells.length < 9) return null;
      return {
        tc_id: cells[0],
        title: cells[1],
        status: cells[2],
        pack_id: cells[3],
        module: cells[4],
        created: cells[5],
        completed: cells[6] === "-" ? null : cells[6],
        task_card_path: cells[7],
        index_path: cells[8],
      };
    })
    .filter(Boolean);
}

module.exports = { parseTaskCardTable };
