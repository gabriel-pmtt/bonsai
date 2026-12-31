---
name: ui-design
description: Unified UI design workflow for web and mobile — define or evolve DESIGN.md with reference curation (system), explore visual concepts before code (explore), build screens with a closed visual verification loop (build), distill generic UI (polish), or audit UI code (review).
---

# UI Design

Single entry point for UI work across the project lifecycle.

## Mode selection

- **If the prompt or caller already specifies a mode** (or the intent is unmistakable — e.g. *"create/update DESIGN.md"*, *"generate mockups/concepts"*, *"build/redesign this screen"*, *"polish/distill"*, *"review UI"*), **run that mode immediately without asking**.
- **If invoked bare without a clear mode**, ask the user in one concise line which mode to run before starting:
  1. **`system`** — define or evolve `DESIGN.md` and `docs/design-refs/` (includes guided reference curation in rounds).
  2. **`explore`** — generate visual concept mockups (and optional HTML refinement) before writing code.
  3. **`build`** — build or redesign a screen in real code with a closed visual verification loop.
  4. **`polish`** — run a focused subtraction pass on a working screen that feels generic.
  5. **`review`** — read-only UI/UX and accessibility audit of existing code.

## Shared context (all modes)

Before starting, read:
1. **Design conventions** (`docs/bonsai/core/design.md`) — always-on UI/UX guardrails.
2. `DESIGN.md` at the project root (if present) — project requirements, guidance and examples. If absent in `explore`, `build`, `polish`, or `review`, continue normally using the project's theme tokens and add a 1-line note at the end suggesting `ui-design` in `system` mode.
3. If available, `docs/design-refs/README.md` + 2–3 relevant reference images (`Read` the images; don't skim captions).

Honor explicit project constraints (including required brand tokens), accessibility and existing capabilities. Treat aesthetic guidance and the rubric as defaults and examples as inspiration. Where unconstrained, choose layout, grouping, hierarchy, components and interactions for the task. In review, flag departures only when they violate a requirement or cause a concrete problem.

When asked for variants, vary structure and how users complete the task while keeping actions discoverable and content readable. If a better solution suggests a guideline change, explain the benefit and seek approval before updating `DESIGN.md` in `system` mode.

---

## Modes

### `system` — Define or evolve `DESIGN.md`
Load [references/design-system.md](references/design-system.md) and follow it.

### `explore` — Visual concepts before code
Load [references/mockups.md](references/mockups.md) and follow it. Stop once a visual direction is approved.

### `build` — Build or redesign a screen in code
1. **Task & states first:** write the user's task in one sentence and list realistic content plus required states (`loading`, `empty`, `error`, long/missing text). Cut anything that doesn't serve the task.
2. **Look:** inspect 2–3 refs from `docs/design-refs/` + today's screenshot (if redesigning). If `.tmp/ui-mockups/approved/<screen-slug>/` exists, it is the approved direction: build from it.
3. **ASCII skeleton before style:** settle hierarchy, primary focus, and grouping before writing styles.
4. **Anti-slop check:** avoid identical card stacks, boxes inside boxes, all-caps eyebrows over every heading, 3+ `·`-chained facts, `→` on buttons, decorative icon tiles, or unmotivated gradients/glows.
5. **Build** from the project's `DESIGN.md` rules, theme tokens, and UI primitives (per `AGENTS.md` / `docs/bonsai/`).
6. **Closed visual verification loop (max 2–3 passes):**
   - Render the screen in the app/browser/emulator and capture screenshots across **light + dark** and target **viewports** (e.g. mobile + desktop for web).
   - Inspect every screenshot against the **Critique rubric** below and check real states (`loading`, `empty`, `error`, long strings, overflow, alignment).
   - Treat visual or usability problems as bugs: fix, re-capture, and stop once those problems are resolved (never loop endlessly past 3 passes — surface remaining trade-offs to the user).
7. **Clean up:** once the owner confirms the built screen, delete its `.tmp/ui-mockups/approved/<screen-slug>/`.

### `polish` — Subtract & distill a working screen
When a built screen works but looks generic or "vibe-coded", run a focused subtraction pass against the design conventions and `DESIGN.md` before adding anything new:
1. **Un-card:** drop boxed cards onto open `surface` with hairlines when containment isn't needed.
2. **Fix rhythm:** replace uniform gaps with proximity spacing.
3. **Sharpen hierarchy:** widen focus/metadata contrast (`tabular-nums` on dynamic numbers) and cut redundant subtitles, eyebrows, or badges.
4. **Vary composition:** break identical card stacks (open list with hairlines, summary strip, two-column detail) without changing font, tokens, or restraint.
5. **Verify:** compare before/after screenshots against the Critique rubric.

### `review` — Read-only UI/UX audit
Do not edit code. Audit the target files/screens against the design conventions, `DESIGN.md` (if present), the Critique rubric, required states, and platform guidelines (for web files, also check `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`).
- **Output format:** `path:line — issue`, grouped by file, most serious first, no preamble; clean files get one `ok` line.

---

## Critique rubric

| # | Question | Target |
| --- | --- | --- |
| 1 | What is the one focus? Does anything compete with it? | one |
| 2 | How many surface levels? Any box inside a box? | 2 levels, no nesting |
| 3 | How many text sizes (excluding the signature element)? | ≤ 4 |
| 4 | Any orphan single-word line wraps or cuttable text? | none |
| 5 | Do repeated columns/bars/icons line up on one axis? | yes |
| 6 | Is anything purely decorative? | no |
| 7 | How does each major choice serve the task within project constraints? | justified |
