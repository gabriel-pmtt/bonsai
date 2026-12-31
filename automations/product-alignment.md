# Product Alignment Automation

Scheduled read-only check across all product areas to catch contradictions, layer leakage, or missing updates across `PRODUCT.md`, `docs/features/*/README.md`, and `docs/features/**/tech.md`.

> This file is a blueprint/prompt repository for scheduled automations (not synced to consumer projects). It runs the [`product-alignment`](../kit/agents/skills/product-alignment/SKILL.md) skill.

## Orca automation setup

Create the scheduled automation (e.g. weekly on `staging`, read-only in its own run workspace):

```bash
orca automations create \
  --name "Product alignment" \
  --trigger "0 9 * * 1" \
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
Use the synced `product-alignment` skill.

- **Scope:** audit **all** product areas in `PRODUCT.md` (if present) and `docs/features/*/README.md` against their `tech.md` / `NN-<phase>/tech.md` docs on this base branch.
- **Mode:** strictly read-only — do not edit any files or create commits.
- **Output:** produce the numbered alignment report so I can reply with the item numbers to apply or skip. If every area is aligned, report `✅ All aligned — no contradictions or missing updates found.` and stop.
```
