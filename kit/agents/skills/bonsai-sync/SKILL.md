---
name: bonsai-sync
description: Install, update, or re-sync @bonsai-dev/cli in a consumer project — auto-detects first-time setup vs. update, wires AGENTS.md and hooks, fixes deterministic breakages, and supports basic diagnosis or full migration.
---

# Bonsai Sync

Manages the full lifecycle of `@bonsai-dev/cli` in a consumer project (first-time setup, version update, or re-wiring after adding a new app/stack) and leaves all changes **uncommitted** for review.

## Mode selection

- **If the prompt or automation already specifies the mode** (e.g. `"basic"`, `"diagnosis"`, `"full migration"`), **run that mode immediately without asking**.
- **If invoked bare** (e.g. `/bonsai-sync` with no mode specified), **ask the user before starting** which mode to run:
  1. **Sync + diagnosis (basic)** — sync kit files, apply deterministic wiring/tooling/check fixes, and report remaining architecture/artifact shifts in read-only `audit` mode.
  2. **Sync + full migration** — sync kit files, apply deterministic fixes, and migrate all mapped gaps/shifts via `bonsai-align` in `align` mode (including the mandatory Exit Gate).

## Auto-detected track

Inspect the repository root before starting:
- **First-time setup** (no `bonsai.json` yet): follow **Track A**.
- **Update / re-sync** (`bonsai.json` already exists): follow **Track B**.

*(If the prompt explicitly requests setup or update, follow that track directly without asking.)*

---

## Track A — First-time setup (greenfield or brownfield)

### 1. Sync & install guard hook

1. Run `pnpm bonsai sync` — creates `bonsai.json`, `.agents/`, and `docs/bonsai/` based on installed packages.
2. Run `pnpm bonsai install-hook` to guard synced files against accidental local edits.
3. Ensure `.agents/.state/` is listed in `.gitignore` (runtime hook state written by `.agents/hooks.json`).
4. Inspect `bonsai.json` and add any missing stack docs or skills for the project's actual stack; if edited, re-run `pnpm bonsai sync`.
5. **Legacy vendored kit:** if the repo contains old vendored copies of kit docs, skills, or hooks outside `docs/bonsai/` and `.agents/`, list them for removal (or remove them in **full migration** mode).

### 2. Wire `AGENTS.md`

Create or update the project's root `AGENTS.md`:
1. Map **every** real code directory in a concise **`Path → Docs`** table pointing only to files that exist under `docs/bonsai/` (and `.agents/skills/` for skill-owned artifact directories like `docs/features/`).
2. Include the project's verification commands (`typecheck`, `lint`, `test`, `build`) from its manifest/scripts.
3. Remind agents that `docs/bonsai/` and `.agents/` are read-only (synced via `pnpm bonsai sync`; local exceptions go in `docs/bonsai/rejected.md`).
4. Use relative Markdown links and run `pnpm bonsai check-links` to verify every link resolves.

### 3. Tooling check (read-only)

Check whether the kit's linter presets are installed and wired in the project's linter config:
- Never overwrite an existing custom linter config without user confirmation.
- If missing or unwired, note it clearly in the final report (or wire it in **full migration** mode).

### 4. Brownfield diagnosis or full migration *(existing projects only)*

Skip if the project is newly scaffolded (greenfield). Otherwise:
- **Sync + diagnosis (basic):**
  1. Run `bonsai-align` in **`audit`** mode (zero sampling, read-only) across every directory in `AGENTS.md` `Path → Docs`.
  2. Also list any local helpers duplicated by installed `@bonsai-dev/*` packages (helper path, replacement package, and exact consumer file count).
- **Sync + full migration:** run `bonsai-align` in **`align`** mode (including the mandatory Exit Gate).

---

## Track B — Update / re-sync (existing kit installation)

### 1. Check & update packages

1. Run `pnpm bonsai check` to confirm `.agents/` and `docs/bonsai/` have no accidental local edits (if it reports modified files, stop and ask before overwriting).
2. Run `pnpm update "@bonsai-dev/*" && pnpm bonsai sync`.

### 2. Inspect diff & apply deterministic wiring/tooling updates

Inspect `git diff --stat .agents/ docs/bonsai/` and `git diff .agents/ docs/bonsai/`:
- **Wiring:** update `bonsai.json`, `AGENTS.md` (especially `Path → Docs`), and repo scripts if any doc/skill moved, was renamed, or a new app/stack was added. If `bonsai.json` changed, re-run `pnpm bonsai sync`. Run `pnpm bonsai check-links`.
- **Tooling / config:** apply any new or updated linter preset wiring, compiler config, or setup changes introduced by the bump.

### 3. Run project checks & fix breakages

Run `typecheck`, `lint`, and `test` (per `AGENTS.md`):
- Fix deterministic type, lint, or test failures caused by the bump directly and re-run until green.
- **Safety brake:** if a breaking change requires an ambiguous product/semantic decision (or hits >15 files in **basic** mode), stop editing those call sites and include the exact scope in step 4.

### 4. Map architecture, contract, or skill-artifact shifts across affected areas

Inspect **both** `git diff docs/bonsai/` and `git diff .agents/skills/`:
- Ignore pure wording, prompt/token trimming, or link-label cleanups.
- For every genuine **architecture, folder-structure, contract, or skill-artifact shift** not already caught by static analysis, run `bonsai-align` in **`audit`** mode scoped to the changed docs' mapped `AGENTS.md` **`Path → Docs`** directories and matching skill-owned repo artifacts (inheriting zero-sampling scans, `docs/bonsai/rejected.md` exclusions, and verbatim rule quotes).
- In **full migration** mode (or if the user approves migrating the mapped shifts), delegate execution and the Exit Gate to `bonsai-align` in **`align`** mode.

---

## Report and stop (never commit or push)

Post one concise vertical report in the user's language (omitting empty sections):
- **Summary:** track executed (`setup` or `update` with `vOld → vNew`), `bonsai.json` / `AGENTS.md` / hook status.
- **Applied:** wiring, tooling/config, and check fixes applied, plus verification results (`typecheck`, `lint`, `test`).
- **Gaps / shifts:** numbered inventory with exact counts and file paths — or `"No follow-up migrations needed."` / `"Exit Gate passed: 0 findings"`.
- **Next steps:** leave changes **uncommitted** for review; if gaps remain, ask whether the user wants to run **`bonsai-align`** (in `align` mode) or adopt gradually via **`review-gate`**.
