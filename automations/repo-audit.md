# Repo Audit Automation

Scheduled read-only audit of `bonsai` itself (`README.md`, `AGENTS.md`, `docs/**`, `automations/**`, `scripts/**`, and `kit/**`).

> This file is a repo-local automation blueprint for `bonsai` itself (not part of `kit/`). It runs the [`repo-audit`](../.agents/skills/repo-audit/SKILL.md) skill.

## Orca automation setup

Create (or update) the scheduled automation on `main` (read-only in its own run workspace):

```powershell
orca automations create `
  --name "Repo audit (Bonsai)" `
  --trigger "30 10 * * 1" `
  --repo github:gabriel-pmtt/bonsai `
  --base-branch main `
  --workspace-mode new-per-run `
  --provider antigravity `
  --disabled `
  --prompt "<paste the Automation Prompt below>"
```

Enable when ready via Orca UI or `orca automations edit --id <id> --enabled`.

## Automation Prompt

```markdown
1. Rename this Orca worktree's sidebar label (keeping the branch in kebab-case) via `orca worktree set --worktree current --display-name 'Repo Audit (Bonsai)' --json` (use `$env:ORCA_CLI_COMMAND` if set).
2. Use this repo's `repo-audit` skill on `main`.
- **Mode:** strictly read-only — do not edit any files, create commits, or push.
- **Output:** produce the numbered audit report (or `No P0/P1 issues found.` if clean) and stop.
```
