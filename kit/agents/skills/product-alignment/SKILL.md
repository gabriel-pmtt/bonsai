---
name: product-alignment
description: Read-only alignment check across PRODUCT.md, docs/features/*/README.md (product docs), and docs/features/**/tech.md (technical docs) to surface contradictions, layer leakage, and missing updates.
---

# Product Alignment

Read-only alignment check across the product and feature documentation layers in a repository:

1. **`PRODUCT.md`** *(optional, repo root)* — High-level product vision, platform & access rules, product principles, **Product areas** table (linking to `docs/features/<area>/README.md`, no Status column), **Uncommitted ideas**, and **Open** questions.
2. **`docs/features/<feature>/README.md`** — Each feature's **100% product** doc (status, what it is, roadmap at a glance with `✅ Built` / `🔜 Next` / `🕓 Planned` / `💭 Exploring`, key product decisions, and links to technical docs). Zero code identifiers, enums, route paths, table names, or internal file paths.
3. **`docs/features/<feature>/tech.md`** *(or `NN-<phase>/tech.md`)* — Living **100% technical** doc of what exists in code today, plus optional temporary `work/` (`work/plan.md`, `work/ui/ui.html`) for active/unshipped work.

## Rules

- **Read-only first:** never edit `PRODUCT.md` or `docs/features/` during the audit. Report findings and wait for the user to decide which layer should be updated.
- **Stay out of source code (`apps/`, `packages/`)** unless the user explicitly asks to verify docs against code as well.

## Procedure

### 1. Read the Product Overview (`PRODUCT.md`, if present)
- Read `PRODUCT.md` (vision, platform & access rules, product principles, **Product areas** table, **Uncommitted ideas**, **Open** questions).
- Verify every area in the **Product areas** table links to an existing `docs/features/<area>/README.md`, flag any `docs/features/<area>/README.md` missing from `PRODUCT.md`, and flag any `Status` column added to `PRODUCT.md` (status belongs in each feature's `README.md`).

### 2. Read the Feature Product Layer (`docs/features/<feature>/README.md`)
- Read each audited feature's `README.md` (status, what it is, roadmap buckets `Built` / `Next` / `Planned` / `Exploring`, key decisions, and phase/tech links).
- Check alignment against `PRODUCT.md` principles, platform & access rules, and uncommitted ideas (e.g. an idea that already shipped in a feature).
- Flag technical leakage in `README.md` (code identifiers, enums, route paths, table names, or internal file paths — only relative links to `tech.md` / `NN-<phase>/tech.md` belong there).

### 3. Read the Feature Technical Layer (`tech.md` & active `work/`)
- Read `docs/features/<feature>/tech.md` (single-phase) or each `docs/features/<feature>/NN-<phase>/tech.md` (multi-phase), plus any active `work/plan.md`.
- If a feature's `README.md` lists `Built` or `Next` work with no corresponding `tech.md` or `work/plan.md`, note that explicitly.
- Focus on product rules, scope boundaries, access rules, maturity status (`Built` vs. what is documented in `tech.md`), and user capabilities — ignore low-level visual/layout details unless they contradict a product principle.
- **Remember what `work/` checkmarks mean:** `tech.md` documents what exists in code; anything inside `work/` (`work/plan.md`) is planned/in-progress, so a `✅` or `[x]` there means *decided or built on the active branch*, **not** necessarily merged to the base branch yet.
- **Don't flag natural layer differences:**
  - Technical, UI, or implementation details in `tech.md` that `README.md` or `PRODUCT.md` intentionally omits to stay product-level.
  - Equivalent phrasing that describes the same product rule, scope, or capability.
  - QoL/cleanup steps against `Built`: `Built` means implemented in the app (not frozen); a feature whose only remaining step in `work/plan.md` is docs-review, polish, or a follow-up sweep is still aligned with `Built`.

### 4. Produce the Alignment Report
Keep the report plain, direct, and easy to reply to by number. Avoid audit jargon ("status drift", "unrecorded addition", "drift").

- **Zero findings is a good result:** if every audited area is aligned in substance, reply with `✅ All aligned — no contradictions or missing updates found.` (plus the `✅ Aligned` overview bullets when auditing multiple areas) and stop. Never invent wording or granularity nitpicks to fill a report.

1. **Overview list** (when auditing multiple areas; never a horizontal table): one bullet per area showing `✅ Aligned` or the count and item numbers (e.g. `- **<Area>:** ⚠️ 2 items (#3, #4)`).
2. **Globally numbered items (`1`, `2`, `3`, ...):** never restart numbering per area, and keep each decision in its own item so the user can reply with bare numbers (`1, 3, 5`). Format each item side-by-side in plain words:

```markdown
### 1. <Plain-English topic> (<Area>)
- **<File/layer A> says:** <what it says, in plain words with a link>
- **<File/layer B> says:** <what the other file says, or that it's missing/outdated>
- **Suggestion:** <one clear sentence — update `PRODUCT.md`, update `docs/features/<feature>/README.md`, update `tech.md` / `work/plan.md`, or flag for a coding agent>
```

Choose the suggestion direction by what makes the most sense:
- *Update `PRODUCT.md`* when high-level principles, platform rules, uncommitted ideas, or the Product areas list fell behind.
- *Update `docs/features/<feature>/README.md`* when shipped reality or a newer decision evolved in a good direction and the feature's product doc fell behind (or leaked technical details).
- *Update `tech.md` / `work/plan.md`* when a newer product decision superseded an older technical doc or brainstorm.
- *Flag for coding agent* when code verification or follow-up implementation is needed.

### 5. Wait for Approval
When items were reported, end with a one-line prompt asking the user to reply with the item numbers to apply, skip, or adjust. Respect layer rules when applying approved edits:
- `PRODUCT.md` and `docs/features/*/README.md` stay 100% product (abstract English concepts only — no code identifiers, enums, route paths, table names, or internal file paths).
- `tech.md` and `work/` edits happen only with explicit user approval.
