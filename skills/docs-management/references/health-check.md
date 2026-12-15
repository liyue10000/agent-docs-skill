# 台账体检（只读）

在仓库根运行。下面的命令都只读，不改任何文件。发现问题后按 SKILL.md §7 处置：
能确定的机械错误直接修，涉及状态判断（关单、废弃、重开、回收）的先问用户。

先定义两个变量和一个函数，后面各项都用：

```bash
D=docs/agent
# 只统计验收节（需求规格 / 验收标准 / 验收）里的 checkbox，测试清单和任务卡里的不算
ac() { awk '/^## /{f=($0 ~ /^## (需求规格|验收标准|验收[[:space:]]*$)/)} f && /^[[:space:]]*- \[x\]/{c++} f && /^[[:space:]]*- \[ \]/{u++} END{printf "%d %d\n", c, u}' "$1"; }
```

## H1 工具对账（必跑）

```bash
ncode docs validate
```

- 末行必须是「0 个错误」。
- `[历史提示]`（`HISTORICAL_SPEC_ID` / `HISTORICAL_SPEC_DATE`）是 10–11 月遗留的重复编号，
  只读，不修。不要为了消掉提示去改旧文件名或旧 ID。
- 有错误时，按本文末的错误码表处理。

## H2 todo 但 AC 已全勾（可能该收尾了）

```bash
for f in $D/*/todo/SPEC-*.md; do read c u < <(ac "$f"); [ "$c" -gt 0 ] && [ "$u" -eq 0 ] && echo "$f AC $c/$c"; done; true
```

命中的不要自动翻 done。去看 SPEC 里有没有 COMPLETION-GATE 记录，列出还差哪几道门
（completion-gate.md G1–G9），再问用户要不要走 T4。

## H3 新近 done，但 AC 未勾、也没有交接节

```bash
SINCE=2026-12-01   # 只查这个日期之后归档的；更早的历史条目不追溯
for f in $D/*/done/SPEC-*.md; do c=$(sed -n 's/^completed: *//p' "$f" | head -1); [[ "$c" < "$SINCE" ]] && continue; read k u < <(ac "$f"); [ "$u" -gt 0 ] && ! grep -q '^## 开发归档与统一测试' "$f" && echo "$f completed $c AC 未勾 $u"; done; true
```

命中说明是假完成，或者漏写了交接节。用户确认过回收的，补上交接节（T5）；
否则问用户是否重开（T10）。

## H4 两册 `updated` 是否跟上

```bash
grep -m1 '^updated:' $D/AGENT.md $D/DONE.md; date +%F
```

本次改了哪本册，哪本的 `updated` 就应该是今天。validate 不查这一项。

## H5 登记标题是否变成了进度日志

```bash
for f in $D/*/todo/SPEC-*.md; do id=$(basename "$f" | grep -o 'SPEC-[0-9]*-[0-9]*'); row=$(grep "^| $id |" $D/AGENT.md | awk -F'|' '{print $3}' | sed 's/^ *//;s/ *$//'); [ ${#row} -gt 60 ] && echo "$id 登记标题 ${#row} 字"; done; true
```

超过 60 字的：把进度叙述挪进 SPEC「实施与验证记录」，登记标题收回为
「frontmatter.title（当前卡点 ≤20 字）」。

## H6 下一个可用编号

```bash
d=$(date +%F); n=$(date +%Y%m%d)
{ ls $D/$d/*/ 2>/dev/null; git ls-tree -r --name-only main -- $D/$d 2>/dev/null; git log --all --name-only --format= --since=3.days -- "$D/$d" 2>/dev/null; } | grep -o "SPEC-$n-[0-9][0-9]" | sort -u | tail -1
```

- 输出为空就用 `-01`，否则取末尾号加 1。
- 三处都要查：本工作树的三个状态目录、`main`、其它分支近三天的提交。
  并行 worktree 同一天建号是历史撞号的主要原因。
- SUP 取号：把 `SPEC` 换成 `SUP`，并把查找范围换成
  `ls $D/supplements/*/ ; git ls-tree -r --name-only main -- $D/supplements`。

## H7 open 开放问题是否两边一致

```bash
awk '/^## 开放问题总览/{s=1;next} s&&/^## /{exit} s&&/^\|/{n++; split($0,a,"|"); if(n==1){for(i in a){g=a[i]; gsub(/ /,"",g); if(g=="sup_id")ci=i; if(g=="status")si=i}} else if(a[si] ~ /open/){x=a[ci]; gsub(/ /,"",x); print x}}' $D/AGENT.md | sort
grep -l '^status: open' $D/supplements/*/SUP-*.md | xargs -n1 basename | grep -o 'SUP-[0-9]*-[0-9]*' | sort
```

- 两段输出应该完全一致。列按表头名称定位，表格列顺序变了也不影响。
- 查哪些 todo SPEC 被 open 的 SUP 卡住：`grep -l 'SUP-xxx' $D/*/todo/SPEC-*.md`。
  被卡住的 SPEC 跑 preflight 会报 `SUP_OPEN_BLOCKS_SPEC`，要先问用户。

## H8 最久没动的 todo

```bash
for f in $D/*/todo/SPEC-*.md; do echo "$(git log -1 --format=%cs -- "$f") $f"; done | sort | head -5
```

两周没有提交的 todo，问用户：还在做 / 暂停（T12）/ 废弃（T6）。

## H9 SPEC 体量

```bash
ls -lS $D/*/todo/SPEC-*.md | head -5 | awk '{printf "%dKB %s\n", $5/1024, $9}'
```

todo SPEC 超过约 60KB 的，多半是「实施与验证记录」太长。按 spec-authoring.md 把较早的记录
移到 `<创建日期>/analysis/`；如果是规格本身太大，建议拆成多份 SPEC。

## H10 进行中 SPEC 的证据是否还在

```bash
grep -ho '/tmp/[^ `）)，。、；{]*' $D/*/todo/SPEC-*.md | sort -u | while read p; do [ -e "$p" ] || echo "已丢失: $p"; done
```

已丢失的日志：在 SPEC 里注明「日志已丢失，以本记录中的计数为准」。完工时需要的证据要重新生成，
存到 `<创建日期>/analysis/`。

## 常见错误码

| 码 | 含义 | 处理 |
|----|------|------|
| `STATUS_MISMATCH` / `PATH_STATUS_MISMATCH` | frontmatter、目录、登记表三处状态不一致 | 以真实进展为准，按对应 T 清单统一三处 |
| `AGENT_DONE_ROW` | AGENT.md 里有 done / deprecated 行 | 移到 DONE.md |
| `DONE_TODO_ROW` | DONE.md 里有 todo 行 | 移回 AGENT.md |
| `SPEC_UNREGISTERED` / `SPEC_NOT_FOUND` | 有文件没登记 / 有登记没文件 | 补登记或修 path |
| `TOTALS_MISMATCH` | `totals` / `oq_totals` 与实际行数不符 | 按实际行数改 |
| `COMPLETED_MISMATCH` / `COMPLETED_DATE_INVALID` | done 没填 `completed`，或与登记表不一致 | 填真实完成日期 |
| `CREATED_MISMATCH` / `SPEC_DATE_MISMATCH` | created 与日期目录不一致 | 以日期目录为准改 frontmatter；不移目录 |
| `DEPRECATED_REASON_MISSING` | deprecated 没写原因 | 补原因；被接管的写「由 SPEC-xxx 接管」 |
| `SPEC_ID_CONFLICT` | 新增了重复编号 | 走 T11 |
| `SUP_UNREGISTERED` | 有 SPEC 的 `related` 引用了没登记的 SUP | 在 AGENT.md 开放问题表补行 |
| `SUP_STATUS_MISMATCH` / `SUP_DECIDED_MISMATCH` / `SUP_IMPACTS_MISMATCH` | SUP 文件与开放问题表不一致 | 对齐 status、decided、`impacts_specs` |
| `SUP_OPEN_BLOCKS_SPEC` | preflight 对象关联了 open 的 SUP | 先问用户裁决 |
| `DEV_LINE_*` | 开发线的状态、入口路径或关联 SPEC 与登记不符 | 已关闭的线迁到 DONE.md；修入口路径 |
| `PLAN_NOT_READY` / `TASK_*` / `TASKS_MISSING` / `CYCLIC_DEPENDENCY` | preflight：任务卡不完整或依赖成环 | 补卡、修依赖后再设 `plan_ready: true` |
| `DESIGN_SECTION_*` | preflight：「全量实现设计」缺失或是占位 | 补写设计 |
