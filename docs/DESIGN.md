# Design: Agent Docs Management

**Date**: 2026-06-05 (extracted 2026-07-15)  
**Status**: packaged as `agent-docs`

## Goal

Build an AI-consumable project documentation system so coding agents can:

- Understand project state (todo / done / deprecated) with low token cost
- Trace each feature from plan to implementation by creation date
- Maintain docs via a mandatory skill HARD-GATE after every feature

Specs are **full implementation specifications** (directly codable), not rough sketches.
Before coding, every implementation plan is converted into machine-checkable atomic task cards.

## Principles

- Progressive disclosure: `AGENT.md` is the only entry; no tree scans
- Stable section anchors across all specs
- Machine-readable frontmatter (`status`, `module`, `spec_id`)
- Single source of truth per module in `modules/<module>.md`
- Planning gate: `plan_ready=true` + valid atomic task cards + an acyclic dependency graph
- Completion gate: per-item acceptance evidence + mainline wiring before `done/` (no fake completion)

## Planning gate

`npm run spec:preflight -- <spec-id>` is the mandatory boundary between planning and implementation. `init` installs a project-local `.agent-docs` runtime, so the gate does not depend on a global binary or a surviving `npx` cache. It validates one todo spec so unrelated backlog items do not block the current task.

Each `TASK-NN` card must declare a single goal, inputs, outputs, exact files, dependencies, at least two execution steps, objective completion criteria, and an independent verification command. The CLI validates deterministic structure and dependency correctness; the skill instructs the AI to review semantic atomicity and coverage before setting `plan_ready: true`.

## Completion gate

Before checking acceptance boxes or moving a spec to `done/`, the skill requires a **COMPLETION-GATE** (C0): production-path evidence per acceptance item, real mainline wiring (not types/helpers/tests alone), non-test callers for public symbols (or an explicitly narrowed acceptance scope), and consumers for side effects. “All tests passed” must not substitute for per-item acceptance. Project-specific tools (e.g. Codegraph) or root `AGENTS.md` rules may refine this; the shared skill stays tool-agnostic.

## Status consistency (three-way)

For every spec, these must match:

1. `frontmatter.status`
2. Directory: `todo/` | `done/` | `deprecated/`
3. Row in `AGENT.md`

Date directory = **creation date** forever; only the status subdirectory changes.

## CLI install path

`agent-docs install-cli` (also run by default from `init`) symlinks the package CLI into `~/.local/bin` (or `--bin-dir`) and, when that directory is missing from `PATH`, appends an export to `~/.bashrc` / `~/.profile` / `~/.zshrc`. This avoids the common failure mode where `npm link` installs into a custom npm prefix that is not on `PATH`, leaving `agent-docs: command not found`. Use `--no-cli` on `init` or `--no-path` on `install-cli` to skip those steps.

## DelveMind ingest

`agent-docs ingest <zip-or-dir>` reads `manifest.json`, archives the package under `docs/agent/inbox/<pack_id>/`, and creates one `todo` SPEC per `detailed_spec` node. Task cards become `TASK-NN` sections with `source` / `source_pack` / `source_node_id` frontmatter for idempotent re-import (`--force` to overwrite). `AGENT.md` gains an **Inbox** table so agents never need to scan `inbox/` trees.

## Non-goals

- No snapshot/versioning of module docs beyond change history tables
- Index regeneration scripts are optional (agents maintain AGENT.md; `validate` enforces)
- Project-specific architecture checklists belong in consumer templates, not the shared package

## Evolution from lawagent

| Removed / generalized | Reason |
|----------------------|--------|
| Web+Agent architecture alignment checklist | Project-specific |
| Hardcoded `../docs/agent` paths | CLI `--docs-dir` |
| Business modules / 57+ specs | Consumer content only |
| Prisma/Next examples in skill workflow | Generic examples |

## Deliverables

1. Skill: `skills/docs-management/SKILL.md`
2. Templates: AGENT / README / spec / module
3. Validator: `scripts/validate-specs.js`
4. CLI: `install-cli` | `ingest` | `init` | `validate` | `preflight` | `install-skill`
