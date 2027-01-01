---
name: repo-audit
description: Evidence-gated, severity-tiered (P0/P1 by default, P2 opt-in) audit of bonsai itself (docs, skills, packages, scripts, AGENTS.md, README.md).
---

# Bonsai Repo Audit

On-demand or scheduled review of `README.md`, `AGENTS.md`, `docs/**`, `automations/**`, `scripts/**`, and `kit/**` (`docs/`, `agents/`, `packages/`) inside `bonsai`. **Read-only until the user approves** (never commit or push).

## 1. Free deterministic checks first

Run `pnpm build`, then `pnpm typecheck`, `pnpm lint`, and `pnpm test` (workspace `dist/` outputs must be built first on fresh checkouts; this already covers TypeScript types, ESLint rules including `src/_private/` boundaries, markdown links, `kit.docs.json`, and `frameworks.json`). If anything fails, report it at the top — do **not** repeat rules that TypeScript, ESLint, or tests already enforce.

## 2. Severity tiers (P0 / P1 by default; P2 opt-in)

Inspect every file in scope (never sample 1–2 files; when the user asks to audit recent changes, scope to the diff/touched files rather than the full repo), splitting across parallel read-only subagents when needed. Classify every candidate finding by severity:

- **P0 — Broken / runtime bug (always report):** crashes, data loss/corruption, broken hooks or guardrails silently bypassed, broken CLI/package entrypoints, or missing required dependencies **on normal, realistic usage or documented contracts** (not hypothetical edge cases).
- **P1 — Contract / boundary / leak (always report):**
  - **Contradictions:** two docs, skills, or scripts giving directly conflicting instructions (cite **both**).
  - **Package ↔ doc drift:** a doc referencing a nonexistent package, export, subpath, or `[ESLint]` tag (or a real public API omitted from its paired doc when consumers need it).
  - **Project-agnostic / OS leaks:** any specific project, app, brand, personal workstation path/OS assumption, or non-generic domain name anywhere in `kit/` or `scripts/`.
  - **Concrete anti-patterns:** UI/transport leakage into core libraries, implicit `process.env` singletons lacking an explicit config factory, or subjective style dogma enforced as linter errors.
  - **Broken consumer links / layer leakage:** generic docs (`core/`, `typescript/`) leaking specific libraries/transports, or default sync producing broken relative links.
- **P2 — Polish / simplification (OPT-IN ONLY — skip silently unless the user explicitly asks to include P2):**
  - Minor prose duplication between docs, small code deduplication/simplifications (<30 lines), optional template/wording polish, or non-breaking edge cases in auxiliary scripts.
  - When P2 is requested, every simplification item must state concretely what is deleted or collapsed (e.g. removes ~40 lines / 1 file).

### Do NOT flag (any tier)

- Anything already enforced by `pnpm typecheck`, `pnpm lint`, or `pnpm test`.
- Wording, tone, or style preferences when a doc or function is already short and clear.
- Alternative ways to write working code that don't fix a bug or concretely delete complexity.
- Short 1-line cross-links between docs (linking is good; *repeating* a rule is the bug).
- Concise diagrams or 1 `✅ / ❌` example per non-obvious concept.
- Deliberate thresholds or rules unless they contradict another doc or ESLint.
- Subjective "best practice" suggestions when the existing code is already clean and idiomatic (zero findings is the expected result on a healthy repo).
- Speculative defensive hardening for rare or undocumented edge cases when the normal path works (e.g. exotic shell characters in file paths, partial-failure cleanup in dev scripts, or unsupported layout variants) — those belong in P2 only when explicitly requested.

## 3. Report and wait

- **Zero findings is a good result:** if all checks pass and no P0/P1 findings (or P2 when explicitly requested) clear the bar above, reply with a single line (`No P0/P1 issues found.`) and stop. Never invent nitpicks or downgrade P2 items into P1 to fill a report.
- Otherwise, write a scannable report in the user's language (no wide tables, no `[P0]`/`[P1]`/`[P2]` item prefixes, and no `Location:`/`Problem:` boilerplate). Structure the output as:
  - A top-level `#` heading and `## P0` / `## P1` (plus `## P2` only when explicitly requested) section headings; omit empty sections. Within each severity, list published packages (`kit/packages/**`) first, then `scripts/`, then `kit/docs/` and `kit/agents/`.
  - Globally numbered items (`1`, `2`, `3`, …) using `#### N. <Category> — <plain-English title> (<scope>)` (e.g. `Bug fix`, `Security`, `Contradiction`, `Doc drift`, `Leak`, `Anti-pattern`, `Simplification`; scopes like `(core)`, `(cli)`, `(scripts)`, `(kit/docs)`, `(kit/agents)`), followed by a blank line and an optional 1-sentence plain summary of what is wrong.
  - One bullet per affected location with a short label and clickable `path:line` link (include **both** locations for contradictions).
  - A required final `Proposal: <1-sentence concrete fix>` bullet so the proposed change is always explicit.

  ```markdown
  # Bonsai Repo Audit

  ## P1

  #### 1. Contradiction — Synced hook guide contradicts CLI install behavior (kit/docs)

  The setup guide tells users to edit `.git/hooks/` manually, while the CLI installs hooks automatically.

  - Guide — `kit/docs/core/setup.md:34`
  - CLI command — `kit/packages/cli/src/bin/commands/install-hook.ts:18`
  - Proposal: Update the guide to document `pnpm bonsai install-hook` instead of manual hook edits.
  ```

Stop and let the user pick which numbers to apply or discuss one by one.
