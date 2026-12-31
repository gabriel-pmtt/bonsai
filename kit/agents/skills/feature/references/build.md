# Phase 2 — Guided Build & Living Docs

Load this when planning or building a feature step by step, or reopening a shipped feature/phase.

This phase uses `execution-plan` as its planning and execution engine (Execution Map, autonomy modes, parallel leaf worktrees, 1 green commit per step, clean resumption) and adds the feature-specific product layers below.

## 1. Plan location & product sections

- **Path:** `docs/features/<feature>/work/plan.md` (or `NN-<phase>/work/plan.md` for multi-phase features).
- **Reopening a shipped feature/phase:** keep `README.md` and `tech.md` untouched as the live baseline and recreate `work/plan.md` beside `tech.md`.
- **Resuming:** follow `execution-plan` clean resumption from the first `pending` row in `work/plan.md`.
- **Reuse check before creating:** before planning new operations, forms, or stateful UI blocks, search sibling domains/features and the shared layer for existing implementations of the same core job, and note in `work/plan.md` which existing primitives will be reused or promoted instead of rebuilt.

Break the phase into focused steps (~5–10 code files or 1 vertical slice per step, dependencies first, visible results early; parallelize disjoint leaves like web/mobile/e2e in child worktrees when helpful). Above the standard **Execution Map** and **Step details**, include these product sections in `work/plan.md`:

```markdown
## Goal & flow
2–3 sentences + compact ASCII flow (link `work/ui/ui.html` anchors if any).

## Rules & edge cases
- Key business rules, permissions, limits, concurrency/rollback guards.

## Decisions *(optional)*
- Non-obvious choices and rejected alternatives to fold into `tech.md` (technical) or `README.md` (product) on close.

## Later *(optional)*
- Deferred ideas to migrate to `README.md` (`## Roadmap at a glance`) or `PRODUCT.md` (`## Uncommitted ideas`) on close.
```

## 2. Feature hooks on top of `execution-plan`

- **Default autonomy mode:** `step-by-step` (before each step, post a 3–5 line go-ahead with goal, main files, and any surprise/risk; skip the pause if the user chose `risk checkpoint` / `full autonomous` or said "continue").
- **Per-step verification & review:**
  - Read only the active `tech.md` (if it exists), `work/plan.md`, the feature's `README.md`, and matching `docs/bonsai/` files from `AGENTS.md`.
  - Before creating new operations, forms, or stateful UI blocks, verify sibling domains/features and the shared layer for an existing primitive to reuse or promote.
  - Run a visual check when UI changed.
- **Per-step report & commit:**
  - Report concisely: **Done** (1–3 bullets in user terms + how it was tested / where to see it) and the proposed commit message.
  - Once approved (or automatically in autonomous modes): update `tech.md` in place with what actually entered the codebase, mark the step `done` with its commit SHA in `work/plan.md`, run `pnpm bonsai check-links`, and commit code + `tech.md` + `work/plan.md` together.

## 3. Feature closeout hooks

In addition to `execution-plan` closeout:

1. Fold non-obvious technical items from `work/plan.md`'s `## Decisions` into `tech.md`'s `## Decisions`, and high-level product decisions into `README.md`'s `## Key decisions`.
2. Update `docs/features/<feature>/README.md` (keeping it 100% product): refresh `**Status:**`, move shipped items to `✅ Built` under `## Roadmap at a glance`, migrate relevant `Later` items into `🕓 Planned` / `💭 Exploring` (or cross-area ideas into `PRODUCT.md`'s `## Uncommitted ideas`), and update `## Phases (technical docs)` or the `tech.md` link.
3. If `PRODUCT.md` exists and this is a new product area, add a row to its **Product areas** table linking to `docs/features/<feature>/README.md` (no Status column).
4. **Delete `work/` completely** (removing `work/plan.md` and `work/ui/`) — only the clean living `README.md` and `tech.md` remain.
5. Run `pnpm bonsai check-links` to confirm no stale links to deleted `work/` files or moved code remain.
