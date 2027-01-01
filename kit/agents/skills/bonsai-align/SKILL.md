---
name: bonsai-align
description: Audit and align a consumer project against its synced docs/bonsai/ rules, skill-owned repo artifacts, AGENTS.md wiring, and bonsai.json — supports read-only audit mode and full alignment/migration mode.
---

# Bonsai Align

Audits and aligns a consumer project (full repo or a selected area) against its synced `docs/bonsai/` rules and synced skill artifact contracts.

## Mode selection

This skill operates in two modes:

- **`audit` *(read-only)*:** exhaustive, zero-sampling audit of the project (or selected area). **Never edit files, create commits, or push.** Produces a closed, globally numbered P0/P1 inventory and stops.
- **`align` *(migrate / apply)*:** starts from a closed gap inventory (running the `audit` procedure first if none exists) and executes the alignment following [migration.md](references/migration.md).

**How to pick the mode:**
- **Explicit mode in the prompt or automation:** if the request already specifies the mode (e.g. `"audit"`, `"read-only"`, `"align"`, `"fix/migrate gaps"`), run that mode immediately **without asking**.
- **No mode specified:** if invoked bare (e.g. `/bonsai-align` with no instructions), **ask the user before starting** whether to run in **`audit`** (read-only diagnosis) or **`align`** (apply fixes/migration) mode.

---

## 1. Deterministic checks first (`audit` & `align`)

1. Run `pnpm bonsai check` (flag any accidental local edits in `.agents/` or `docs/bonsai/`) and `pnpm bonsai check-links` (flag any broken relative Markdown links as **P0** wiring/doc drift).
2. Check wiring:
   - Every doc or skill path referenced in `AGENTS.md` (`Path → Docs`) exists under `docs/bonsai/` or `.agents/skills/`.
   - `bonsai.json` includes docs matching the stacks actually installed in the repo.
   - **ESLint flat-config clobbering:** if the project uses `@bonsai-dev/eslint`, inspect `eslint.config.*` files for follow-up blocks after `...frontendLayerRules().configs(...)` or `...serverRules().configs(...)` that call `composeRules(...)` (or re-declare `@typescript-eslint/no-restricted-imports` / `no-restricted-syntax`) on overlapping `files` globs — later flat-config blocks silently overwrite earlier layer boundary rules. Flag as **P0** and recommend passing per-layer presets via `.configs({ shared, ... })`.
3. Run the project's `typecheck`, `lint`, and `test` scripts (from `AGENTS.md` / `package.json`). Note any failing checks at the top — do **not** repeat rules that static analysis already reported.

## 2. Exhaustive scoped audit (zero sampling, read-only)

Derive the target areas from the project's `AGENTS.md` **`Path → Docs`** table (never assume stack-specific folder names) **plus** synced skill-owned repo artifacts:

1. **Code & doc directories (`docs/bonsai/`):** for each doc-group in scope, list **every** source file under its mapped directories — do **not** sample "1–2 representative files".
2. **Skill-owned repo artifacts (`.agents/skills/`):** include every `AGENTS.md` **`Path → Docs`** row pointing to a synced skill (e.g. `docs/features/` → `feature`) as well as known skill-owned artifacts present in the repo when their owning skill is synced (e.g. `PRODUCT.md` / `docs/features/` for `feature`, `DESIGN.md` / `docs/design-refs/` for `ui-design`). List **every** matching artifact file in scope (never sampling) and check it against the synced skill's declared folder-layout and file-format rules (`SKILL.md` and its `references/*.md` — e.g. legacy/deprecated files, missing required sections, unclosed `work/` folders on completed features/phases).
3. Combine:
   - **Targeted searches (`grep` / ripgrep)** across the mapped directories and skill-owned artifacts for mechanically searchable contract or layout drift (deprecated APIs, forbidden imports/patterns, naming conventions, legacy artifact filenames/markers).
   - **Full semantic review in parallel:** dispatch read-only subagents in parallel (one per doc-group or skill-artifact set, splitting large groups into batches of ~15–25 files so no reviewer overflows context) to read **all** files in each batch against the exact docs or synced skill files for that group, passing matching entries from `docs/bonsai/rejected.md` (if present) as a "Do NOT flag" list. Require every finding to quote its written rule **word for word** with doc or skill path and line (`<doc-or-skill>:<line> "<quote>"`), and verify/drop any finding whose quote does not match.

Flag an issue **only** with concrete file-backed evidence, classified into two conformance severities:
- **P0 — Structural / wiring violations:**
  - **Architecture / boundary violations:** files placed in the wrong layer, forbidden cross-boundary imports, leaking private internals, or broken folder conventions (including skill-owned artifact layout violations such as legacy files or unclosed `done` work folders).
  - **Wiring / kit drift:** broken `AGENTS.md` doc/skill links, stale `bonsai.json` entries, unused/unwired kit integrations, or accidental local edits under `.agents/` / `docs/bonsai/`.
- **P1 — Contract / pattern drift:** code or skill-owned repo artifacts diverging from documented conventions in `docs/bonsai/` or synced `.agents/skills/` that static analysis doesn't catch (error/result handling, data-fetching/query patterns, schema/validation boundaries, test fixture/selector patterns, complexity/extraction rules, or missing required sections / format drift in skill-owned docs).

**Group repeated patterns into one item** with an **exact count and complete list of affected file paths** (never "and a few other files") so the report can serve as a closed migration checklist.

### Do NOT flag

- Anything already listed in `docs/bonsai/rejected.md`.
- Rules already enforced and reported by the linter / typechecker in step 1.
- Naming/wording preferences, minor formatting, or business logic opinions not backed by a written rule in `docs/bonsai/` or a synced skill's artifact contract.

## 3. Report & next step

- **Zero findings:** if all checks pass and nothing clears the evidence bar above, reply with `✅ Project aligns with docs/bonsai/ — 0 findings.` and stop. Never invent nitpicks.
- **In `audit` mode:** write a scannable report in the user's language (no wide tables, no `[P0]`/`[P1]` item prefixes, no `Evidence:` boilerplate, and no pasted verbatim rule quotes). Keep verbatim quote verification strictly as an internal check (step 2 — drop any finding whose quote does not match word-for-word). Structure the output as:
  - A top-level `#` heading and `## P0` / `## P1` section headings (P0 first, then P1; omit empty sections).
  - Globally numbered items (`1`, `2`, `3`, …) using `#### N. <Category> — <plain-English title>` (e.g. `Boundary`, `Wiring`, `Contract`, `Artifact`, `Security`), followed by a blank line and an optional 1-sentence plain summary of what is wrong.
  - One bullet per affected file with a short label and `path:line` link (add `→ target` for moves/renames) — list **every** affected file (never "and a few others").
  - A `Rule: <doc-or-skill>:<line>` bullet, followed by a required final `Proposal: <1-sentence concrete fix>` bullet so the proposed change is always explicit.

  ```markdown
  # Bonsai Audit

  ## P0

  #### 1. Boundary — Shared schema imported from a feature module

  Importing a schema directly from another feature creates a cross-feature dependency.

  - Orders router — `src/features/orders/router.ts:14`
  - Shared schema — `src/features/items/order.schema.ts:1` → `src/shared/schemas/order.schema.ts`
  - Rule: `docs/bonsai/architecture.md:42`
  - Proposal: Move the order schema into `src/shared/schemas/` and update all imports.
  ```

  - End by asking which numbers the user wants to fix (via `bonsai-align` in `align` mode) or record as intentional exceptions in `docs/bonsai/rejected.md`, then stop.
- **In `align` mode:** proceed directly to [migration.md](references/migration.md) using the closed inventory.
