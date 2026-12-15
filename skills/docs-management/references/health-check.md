# 台账体检（只读）

在仓库根执行。全部命令只读，不改文件。发现的问题按 SKILL.md「D. 体检后的处置」处理：
能确定的登记错误直接修；涉及状态判断（关单、废弃、回收）的先问用户。

```bash
D=docs/agent
```

## H1 工具对账（必跑）

```bash
ncode docs validate            # 等价 npm run spec:validate
```

- 末行必须是「0 个错误」。`[历史提示]`（`HISTORICAL_SPEC_ID` / `HISTORICAL_SPEC_DATE`）是
  10–11 月遗留的重复编号，只读不修，**不要**为消掉提示去改旧文件名或旧 ID。
- 出现错误时按错误码处理，常见码见本文末表。

## H2 todo 但 AC 已全勾（疑似该收尾）

```bash
for f in $D/*/todo/SPEC-*.md; do c=$(grep -c '^\s*- \[x\]' "$f"); u=$(grep -c '^\s*- \[ \]' "$f"); [ "$c" -gt 0 ] && [ "$u" -eq 0 ] && echo "$f ($c/$c)"; done; true
```

命中项不要自动翻 done：列给用户，说明 AC 全勾、还差哪些门（全量测试、Demo、交付），问是否走完工。

## H3 新近 done 但 AC 未勾、又没有交接节

```bash
SINCE=2026-12-01   # 只查这之后归档的；更早的历史条目不追溯
for f in $D/*/done/SPEC-*.md; do c=$(sed -n 's/^completed: *//p' "$f" | head -1); [[ "$c" > "$SINCE" || "$c" == "$SINCE" ]] || continue; u=$(grep -c '^\s*- \[ \]' "$f"); [ "$u" -gt 0 ] && ! grep -q '^## 开发归档与统一测试' "$f" && echo "$f (completed $c, 未勾 $u)"; done; true
```

命中 = 假完成或漏写交接。补「开发归档与统一测试」节（用户确认过回收时），否则问用户是否退回 todo。

## H4 两册 `updated` 是否跟上

```bash
grep -m1 '^updated:' $D/AGENT.md $D/DONE.md; date +%F
```

本次改了哪本册，哪本的 `updated` 就改成今天。validate 不查这一项，只能靠自查。

## H5 登记标题是否变成进度日志

```bash
for f in $D/*/todo/SPEC-*.md; do id=$(basename "$f" | grep -o 'SPEC-[0-9]*-[0-9]*'); row=$(grep "^| $id |" $D/AGENT.md | awk -F'|' '{print $3}' | sed 's/^ *//;s/ *$//'); [ ${#row} -gt 60 ] && echo "$id 登记标题 ${#row} 字"; done; true
```

超过 60 字的，把进度叙述挪进 SPEC「变更记录」或「实施进展」，登记标题收回到
「frontmatter.title + 一句当前卡点（≤20 字）」。

## H6 今天的下一个编号

```bash
d=$(date +%F); n=$(date +%Y%m%d)
{ ls $D/$d/*/ 2>/dev/null; git ls-tree -r --name-only main -- $D/$d 2>/dev/null; git log --all --name-only --format= --since=3.days -- "$D/$d" 2>/dev/null; } | grep -o "SPEC-$n-[0-9][0-9]" | sort -u | tail -1
```

输出为空 → 用 `-01`；否则末尾号加 1。三处都要看：本工作树三个状态目录、`main`、其它分支近三天的提交
（并行 worktree 同日建号是历史撞号的主因，见 H1 的历史提示）。SUP 编号同理，把 `SPEC` 换成
`SUP`、目录换成 `$D/supplements`。

## H7 open 开放问题与受影响 SPEC

```bash
awk '/^## 开放问题总览/,0' $D/AGENT.md | grep '^| SUP' | awk -F'|' '$5 ~ /open/ {print $2, $9}'
grep -l '^status: open' $D/supplements/*/SUP-*.md
```

两条输出的 SUP 集合应一致。open 的 SUP 若在某 todo SPEC 的 `related` 里，该 SPEC preflight 会报
`SUP_OPEN_BLOCKS_SPEC`——先问用户裁决这个问题。

## H8 todo 最久未动

```bash
for f in $D/*/todo/SPEC-*.md; do echo "$(git log -1 --format=%cs -- "$f") $f"; done | sort | head -5
```

超过两周没提交的 todo，向用户确认：仍在做 / 暂停（写进 AGENT 行的卡点）/ 废弃。

## 常见错误码

| 码 | 含义 | 处理 |
|----|------|------|
| `STATUS_MISMATCH` / `PATH_STATUS_MISMATCH` | frontmatter、目录、登记表三处状态不一致 | 以真实进展为准统一三处 |
| `AGENT_DONE_ROW` | AGENT.md 里出现 done/deprecated 行 | 行移到 DONE.md |
| `DONE_TODO_ROW` | DONE.md 里出现 todo 行 | 行移回 AGENT.md |
| `SPEC_UNREGISTERED` / `SPEC_NOT_FOUND` | 有文件没登记 / 有登记没文件 | 补登记或修 path |
| `TOTALS_MISMATCH` | frontmatter `totals` / `oq_totals` 计数不对 | 按实际行数改 |
| `COMPLETED_MISMATCH` / `COMPLETED_DATE_INVALID` | done 未填 `completed` 或登记表不一致 | 填真实完成日期 |
| `DEPRECATED_REASON_MISSING` | deprecated 没写原因 | 写原因，被接管时写「由 SPEC-xxx 接管」 |
| `SPEC_ID_CONFLICT` | 新增的重复编号 | 改新文件编号（按 H6 重新取号） |
| `SUP_UNREGISTERED` / `SUP_STATUS_MISMATCH` / `SUP_IMPACTS_MISMATCH` | SUP 文件与开放问题表不一致 | 对齐 status、decided、`impacts_specs` |
| `SUP_OPEN_BLOCKS_SPEC` | preflight 对象关联了 open 的 SUP | 先问用户 |
| `DEV_LINE_*` | 开发线表的状态、入口路径或关联 SPEC 与登记不符 | 关闭的线迁 DONE.md；修入口路径 |
| `PLAN_NOT_READY` / `TASK_*` / `TASKS_MISSING` | preflight：任务卡不完整 | 补卡后再设 `plan_ready: true` |
| `DESIGN_SECTION_*` | preflight：「全量实现设计」缺失或是占位 | 补设计 |
