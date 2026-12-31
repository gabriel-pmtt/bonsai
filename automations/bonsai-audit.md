# Bonsai Audit Automation

Scheduled read-only audit of a consumer project against its synced `docs/bonsai/` conventions, synced skill-owned repo artifacts (`.agents/skills/`), `AGENTS.md` wiring, and `bonsai.json`.

> This file is a blueprint/prompt repository for scheduled automations (not synced to consumer projects). It runs the [`bonsai-align`](../kit/agents/skills/bonsai-align/SKILL.md) skill in `audit` mode.

## Orca automation setup

Create the scheduled automation (e.g. twice a week — Monday & Thursday at 09:00 — read-only in its own run workspace):

```bash
orca automations create \
  --name "Bonsai audit" \
  --trigger "0 9 * * 1,4" \
  --repo name:<your-repo> \
  --base-branch staging \
  --workspace-mode new-per-run \
  --provider antigravity \
  --disabled \
  --prompt "<paste the Automation Prompt below>"
```

Enable when ready via Orca UI or `orca automations edit --id <id> --enabled`.

## Automation Prompt

```markdown
Use the synced `bonsai-align` skill in **`audit`** mode.

- **Scope:** audit the project against its synced `docs/bonsai/` rules, synced skill-owned repo artifacts (`.agents/skills/`), and `AGENTS.md` `Path → Docs` table on this base branch.
- **Mode:** `audit` (strictly read-only — do not edit any files, create commits, or ask which mode to run).
- **Output:** produce the numbered audit report so I can pick which items to fix, move to worktrees, or record in `docs/bonsai/rejected.md`. If everything aligns, report `✅ Project aligns with docs/bonsai/ — 0 findings.` and stop.
```
