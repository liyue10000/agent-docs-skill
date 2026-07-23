# Design: Agent Docs Management

**Date**: 2026-06-05 (extracted 2026-07-15)  
**Status**: packaged as `agent-docs`

## Goal

Build an AI-consumable project documentation system so coding agents can:

- Understand project state (todo / done / deprecated) with low token cost
- Trace each feature from plan to implementation by creation date
- Maintain docs via a mandatory skill HARD-GATE after every feature

Specs are **full implementation specifications** (directly codable), not rough sketches.

## Principles

- Progressive disclosure: `AGENT.md` is the only entry; no tree scans
- Stable section anchors across all specs
- Machine-readable frontmatter (`status`, `module`, `spec_id`)
- Single source of truth per module in `modules/<module>.md`

## Status consistency (three-way)

For every spec, these must match:

1. `frontmatter.status`
2. Directory: `todo/` | `done/` | `deprecated/`
3. Row in `AGENT.md`

Date directory = **creation date** forever; only the status subdirectory changes.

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
4. CLI: `init` | `validate` | `install-skill`
