---
name: review-gate
description: Review gate running convention and logic reviewers in parallel on specified files or folders to fix bugs and safe local wins. Use only when the user asks for a review or another skill calls it, never automatically at the end of a task.
---

# Review gate — review, triage, fix, repeat

Answers three questions for the files or folders passed by the caller (if none were given, ask what to review): **is anything broken?**, **does the code follow the written rules referenced in `AGENTS.md`?**, and **is any changed logic doing far more work than needed?** Never commit as part of the gate.

## 1. The free checks first

- Run the project's build/typecheck and linter (from `AGENTS.md`, with auto-fix when supported) on **only the touched packages/files** first. Fix remaining errors before spending any agent.
- **Markdown links:** run `pnpm bonsai check-links` and fix any broken relative links before spending any agent.
- **Unused / single-consumer exports:** run `pnpm exec knip` (if installed) or check the callers of touched shared helpers, then delete or inline them per `core/conventions.md`.

## 2. The reviewers, in parallel

A small change (under ~40 lines, no file created or moved) skips `convention-reviewer` (check those lines against the docs yourself); `logic-reviewer` still runs on any behavior change.

Otherwise, dispatch both reviewers in one message:

1. **One [`convention-reviewer`](references/convention-reviewer.md)** with the changed files (noting new files and changed lines/symbols), the doc paths of every matching row in the project's `AGENTS.md` `Path → Docs` table (include the folder-structure doc when a file was created, moved, or renamed), and matching entries from `docs/bonsai/rejected.md` (if present) as its "Don't flag" list.
2. **One [`logic-reviewer`](references/logic-reviewer.md)** with only the files whose behavior or logic changed (skip pure import/route/href renames).

Past ~12 files, split each reviewer by area (one per `Path → Docs` row).

## 3. Triage: you are the filter

**Quote check first, mechanically.** `Grep` a distinctive part of each convention finding's quoted rule in its doc: not found or says something else → drop it without weighing it further.

For every finding left:

| Finding | Fix now | Ask | Drop |
| --- | --- | --- | --- |
| **Bug** | Can realistically happen, or rare but severe (data loss, private data leak, broken auth) | Rare and not severe, unless the fix is 1–2 lines (then fix it) | Can't happen: a guard or schema already blocks it |
| **Improvement** (broken written rule or simpler code) | Clear, local, same behavior | Several files, changes behavior/UI/API, or most of the codebase does the same (the doc may be stale) | Personal taste, the quoted rule isn't in the doc, or the fix breaks another rule |
| **Outside the change** | Never | Real problem | Anything else |

A bug that needs several coincidences to happen is rare. Ask about a rare bug in one line, with a recommendation.

## 4. Re-verify after fixes

Re-run typecheck, lint, and relevant unit tests. **Default to 1 review round** — run a 2nd `logic-reviewer` pass on touched lines only if a fix introduced non-trivial new behavior or state flow (**2 rounds max**).

## 5. Report

Follow [report.md](references/report.md). Wait for the answer to the **To decide** items; with none, the gate is done.

**When the user rejects an item** (undo the change first if it was already fixed):
- **Doc is ambiguous or says too much:** ask once whether to clarify line X of `<doc>` (edit project-local `AGENTS.md` directly; dispatch synced kit docs via `bonsai-propose`).
- **Doc is clear and reviewer misread it**, or intentional exception: add one line to `docs/bonsai/rejected.md` (`area — what not to flag — why`).
