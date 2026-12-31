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
- Otherwise, post a short, globally numbered vertical list (`1`, `2`, `3`, …) in the user's language, ordered P0 → P1 (→ P2 if requested) — and within the same severity, list published packages (`kit/packages/**`) first, then `scripts/`, then `kit/docs/` and `kit/agents/` — with no wide tables. Start every item with a bold severity + scope/package + category tag (e.g. `**[P0 · core · Bug fix]**`, `**[P1 · cli · Bug fix]**`, `**[P1 · kit/docs · Broken consumer links]**`, `**[P1 · kit/agents · Contradiction]**`, `**[P1 · scripts · Package ↔ doc drift]**`), so the user immediately sees whether the item belongs to a published package, docs, skills, or internal tooling. Follow with: **Location** (clickable link — both links for contradictions), **Problem** (1 sentence with concrete evidence), and **Proposal** (1 sentence).

Stop and let the user pick which numbers to apply or discuss one by one.
