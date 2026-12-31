---
name: execution-plan
description: Structured multi-step execution plans — unified Execution Map format, autonomy modes, dependency-ordered waves, parallel leaf worktrees, 1 green commit per step, clean resumption, and closeout.
---

# Execution Plan

Structured workflow for planning and executing multi-step work without context rot, merge conflicts, or broken working trees.

## 1. When to use a plan

- **Small / single-pass work** (1 focused step, no cross-layer dependencies, low risk of exceeding one session): execute directly without creating a plan file.
- **Multi-step / cross-layer work:** create a single temporary plan file at `.execution-plan.md` in the repo root (or at a custom path when specified) and delete it on closeout.

## 2. Plan anatomy

Keep everything in one temporary Markdown file:

```markdown
# Plan — <Title>

**Status:** ready · **Updated:** YYYY-MM-DD · **Branch:** `<branch>` *(optional)*

<!-- Optional context sections (e.g. Goal & flow, Rules, Exceptions) go above the Execution Map -->

## Execution Map

| Step | Scope | Where it runs | Mode & visibility | Why | Status / Commit |
| --- | --- | --- | --- | --- | --- |
| 1 | Shared foundation / schema | Main plan branch | Clean sequential worker (live) | Unlocks downstream layers | pending |
| 2 | Backend / contract layer | Main plan branch | Clean sequential worker (live) | Depends on step 1 | pending |
| 3a | Web app (`apps/web/`) | Child worktree (`<plan>-web`) | Parallel visible worktree | Disjoint leaf after contract locks | pending |
| 3b | Mobile app (`apps/mobile/`) | Child worktree (`<plan>-mobile`) | Parallel visible worktree | Disjoint leaf after contract locks | pending |
| 4 | Final verification & cleanup | Main plan branch | Clean sequential worker (live) | Verifies full repo after merges | pending |

## Step details

### 1. <Step name>
- **Targets:** `<directories, packages, or entry files>`
- **Acceptance:** `typecheck`, `lint`, `test` *(plus any extra checks for this step)*
```

Adapt rows to the actual work (omit unused layers; use plain sequential rows `1`, `2`, `3` when nothing needs parallel leaf worktrees).

## 3. Single up-front approval & autonomy mode

Confirm the plan, any open semantic/product decisions, and the autonomy mode **once** before writing code (unless a default mode is already specified):

- **`step-by-step`:** pause for human review after every step (recommended for interactive product/UI work).
- **`risk checkpoint`:** run coupled foundation steps automatically, pause once at the risk checkpoint (e.g. after schema/backend/contract locks), then run remaining steps through closeout (recommended for large refactors/migrations).
- **`full autonomous`:** run all steps straight through to closeout without pausing.

## 4. Execution rules

- **Dependency order first:** never parallelize coupled layers (e.g. DB/schema → backend → shared wire contract) — run them sequentially on the main plan branch.
- **Parallelize only disjoint leaves:** independent leaf layers (e.g. web, mobile, e2e, disjoint packages) may run in parallel in separate visible child worktrees (`orca worktree create` or `git worktree add`) once the shared contract step is green, then merge back sequentially.
- **Clean-context workers:** when main context grows heavy or a step is large, delegate the step to a fresh subagent/worker with only the plan file, target files, and relevant `docs/bonsai/` docs.
- **Deterministic codemods first:** for bulk mechanical renames, import rewrites, or folder restructures, write and run a temporary Node/TS codemod script instead of hand-editing dozens of files via LLM edits. Delete the temporary script before committing the step.
- **1 green commit per step:** run the step's verification suite (`typecheck`, `lint`, `test`, plus any extra step checks) until green. Commit the step (asking first in `step-by-step` mode), update its row in the **Execution Map** to `done` with the commit SHA, and move on. **Never push or open a PR automatically** unless explicitly asked.
- **Clean resumption:** if a session is interrupted by quota or context limits, a fresh session reads the plan file and resumes from the first `pending` row with a clean working tree — no re-planning.

## 5. Closeout

Once every step in the **Execution Map** is `done`:

1. Run the project's full verification suite (`typecheck`, `lint`, `test`, `build`) and `pnpm bonsai check-links`.
2. Run any extra closeout steps required for the task (e.g. folding living docs or running a final audit).
3. **Delete the temporary plan file** (or its temporary working directory) and commit the cleanup (or include it in the final step commit).
4. Report the branch name, step commit SHAs, and final verification summary.
