---
name: bonsai-propose
description: Propose a convention or skill improvement to bonsai from any consumer project without editing .agents/ locally, preparing the change on a local branch in bonsai for review.
---

# Bonsai Propose — update `bonsai` from a project chat

`.agents/` and synced `docs/bonsai/` files in consumer projects are **read-only** (only `docs/bonsai/rejected.md` is local). When you spot a global convention or skill improvement while working inside a project worktree, never edit `.agents/` or synced `docs/bonsai/` files here — hand it off directly to a fresh `bonsai` worktree in Orca that will prepare the change on a local branch for review (without pushing or opening a PR automatically).

## 1. Make the proposal 100% project-agnostic

Before dispatching:
- Strip all project-specific names, repo names, package scopes, ports, and domain terms — replace with generic examples (`orders`, `items`, `users`, `@app/...`).
- Verify the rule truly belongs in the shared kit. If it only applies to this project (ports, guardrails, project-specific exceptions), put it in `AGENTS.md` (or `docs/bonsai/rejected.md` for exceptions) instead and stop.
- State clearly: **which file(s)** in `bonsai` should change, **what** rule/behavior to add or adjust, and **why** (the concrete problem observed).

## 2. Spin up an Orca worktree + chat on `bonsai`

Run `orca worktree create` (using the `ORCA_CLI_COMMAND` env var if set) with `--project github:gabriel-pmtt/bonsai`, a concise human-readable `--name` (e.g. `"React Effect Rule"`), a matching kebab-case `--branch` (e.g. `react-effect-rule`), `--no-parent`, `--agent <current-agent>`, `--surface chat`, `--json`, and `--prompt` containing the project-agnostic brief plus these finish instructions:
1. Keep all edits 100% project-agnostic (no consumer project names) and verify any markdown links/paths you touch resolve.
2. Commit on this local branch only — **never push to `origin` or open a PR automatically**; wait for the user to review the diff first.
3. Reply with the branch name and a short summary of what changed so the user can review before pushing or opening a PR.

If the Orca CLI is unavailable in this environment, give the user the exact project-agnostic brief to paste into `bonsai` directly.

## 3. Confirm and stay focused

Reply in 1–2 lines confirming the `bonsai` worktree/chat was created (with its name/path) and that it will prepare the change locally for review, then continue the current project task without touching `.agents/` or synced `docs/bonsai/` files.
