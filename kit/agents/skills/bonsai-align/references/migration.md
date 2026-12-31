# Bonsai Align — Migration Mode (`align`)

Load this file only when running `bonsai-align` in **`align`** mode (or when the user approves fixing items from an `audit` report).

## 1. Scope & size threshold

Start from the closed, file-backed gap inventory (from the `audit` pass or `bonsai-sync`).

- **Small (`< 25–30` affected files):** execute directly in one pass on the current branch, then run the mandatory **Exit Gate** (section 4). Do not create `.bonsai-plan.md`.
- **Large (`30+` affected files):** create a dedicated migration branch (e.g. `chore/bonsai-align`) and follow `execution-plan` using `.bonsai-plan.md` at the repo root with the alignment layers below.

## 2. Brownfield plan layers (30+ files)

Use the standard **Execution Map** and execution engine from `execution-plan` (default autonomy mode: **`risk checkpoint`**), adding:

- **Exceptions & legacy checks** above the Execution Map:
  - Recorded `docs/bonsai/rejected.md` exceptions that must stay untouched.
  - Exact legacy-pattern searches (`grep`) that must return `0` matches before closing.
- **Typical brownfield wave order** (adapt to actual project directories; omit waves with `0` gaps):
  1. Drop-in `@bonsai-dev/*` helper swaps *(sequential — zero behavioral change; unlocks later waves)*
  2. DB & schema conventions *(sequential — coupled foundation)*
  3. Backend internal layers (`domains/`, `use-cases/`, `routers/`) *(sequential — depends on schema)*
  4. Wire contract & client query layer *(sequential — shared contract consumed by all clients)*
  5. Disjoint leaf apps (`apps/web/`, `apps/mobile/`, `e2e/`) *(parallel visible child worktrees, e.g. `bonsai-align-web`, `bonsai-align-mobile`, `bonsai-align-e2e`, merged back sequentially once wave 4 is green)*
  6. Linter preset lock-in, `.bonsai-plan.md` removal & Exit Gate *(sequential — verifies full repo after merges)*

## 3. Linter preset lock-in (final wave)

In the final wave (after code conforms), wire or tighten `@bonsai-dev/eslint` (or the stack's equivalent linter presets) using safe per-layer composition (e.g. `frontendLayerRules().configs({ shared, features, ... })` / `serverRules().configs({ shared, ... })` — never follow-up blocks that silently overwrite `no-restricted-imports` or `no-restricted-syntax`), so future edits cannot regress.

## 4. Mandatory Exit Gate (closeout hook)

In addition to `execution-plan` closeout (deleting `.bonsai-plan.md`, running full verification + `check-links`, and never pushing/opening a PR automatically):

1. Run `pnpm bonsai check` — must pass with `0` errors.
2. Re-run every legacy-pattern search (`grep`) used during alignment and confirm **`0` remaining matches**.
3. Dispatch a fresh, clean-context **`bonsai-align`** pass in **`audit`** mode (read-only subagent(s) over all mapped `AGENTS.md` `Path → Docs` directories and skill-owned repo artifacts) and confirm **`✅ 0 findings`** (excluding recorded `docs/bonsai/rejected.md` exceptions).
4. Report the branch name, wave commit SHAs, and Exit Gate confirmation.
