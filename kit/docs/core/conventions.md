# General Conventions

Language-agnostic principles for how code is shaped, scoped, and laid out across any stack. Stack-specific rules (types, linting, folder layout) live in each language or framework's own doc.

**At a glance**

```text
One function doing 3+ jobs?         → Top-down orchestration: thin orchestrator + named steps, same file
Helper / mapper / fragment?         → Inline until it has 2+ real consumers AND real branching/invariant logic
2nd variant of an existing job?     → Search sibling folders/shared layer first; extract & reuse, never copy-paste
Receiver reads < half an object?    → Pass only the fields it actually reads
```

---

## Top-Down Orchestration (Complex Functions)

A function or method juggling **3+ distinct jobs** (e.g. sequential DB reads/writes, state machine, transaction, or a multi-step submit) becomes a **thin orchestrator** at the top calling **private named steps below it in the same file/class**.

```text
// ✅ orchestrator first (~20 lines), private named steps below in the same file/class
saveItem(input, userId):
  category = findCategory(input.categorySlug)
  if !category -> return err("category_not_found")

  saved = input.publicId
    ? updateItem(input, userId)
    : insertItem(input, userId)
  if !saved.ok -> return saved

  return ok(saved.data)

// private steps below:
findCategory(categorySlug) { … }
insertItem(input, userId)  { … }
updateItem(input, userId)  { … }
```

- **Return values or typed Results instead of throwing for expected flow:** simple lookup steps return `null`; steps with multiple failure paths return a typed Result/error so the orchestrator bubbles errors up directly instead of catching exceptions or inventing ad-hoc status unions.
- **Pre-compute before side-effects:** finish read-only checks before transactions, mutations, or navigations.
- **Don't over-decompose:** a 40-line single-purpose action or a 5-line block stays inline.

---

## When to Extract (Avoid Premature Abstraction)

**Default to inlining.** Extract a helper, mapper, or query fragment only when **both** are true:

| 2+ real consumers? | Branching, calculation, or invariant logic whose divergence would cause a bug? | Do |
| --- | --- | --- |
| no | no / yes | inline |
| yes | no | inline (duplicating a pure mapper, label map, or field list beats a wrong abstraction) |
| yes | yes | extract |

Inline local query fragments, single-feature constants, label maps, and one-line helpers, even at 2 call sites. Keep separate: multi-step orchestrators, shared schemas/utilities with 2+ real callers, cross-app domain constants/limits/labels, and cross-feature config or policy registries where other domains register new entries without editing the engine or handler.

---

## Check & Promote on the 2nd Consumer (Reuse Before Rebuilding)

The symmetric rule to inlining on consumer #1 is **reusing on consumer #2**:

- **Search before building:** before writing a new mutation, query, workflow, form, or stateful UI block — especially a variant of an existing capability (e.g. an admin/owner variant of a user action, or a second form extending the same base schema) — search sibling domains/features and the shared layer for an existing implementation that already solves the core job.
- **Extract and wrap on the 2nd real consumer:** promote the shared primitive into `_private/` (within the same domain/feature) or the shared layer (across domains/features) and wrap only what differs (auth/role check, extra fields, presentation). Never reimplement or copy-paste a parallel version.
- **Prefer composition over prop-heavy UI wrappers:** when 2+ screens arrange modular/compound UI primitives similarly, keep the composition inline per feature instead of building a pre-assembled template wrapper driven by many config props — extract only the shared stateful logic/invariant or a small atomic control.

---

## File Layout, Coupling & Copy

- **Public API / exports at the top, private helpers below.** Don't expose or export what isn't read outside the file or module.
- **Code, identifiers, comments, docs, and error slugs stay in English.** UI copy uses plain literals at usage sites in the project's configured language (default English, unless the project specifies otherwise in `AGENTS.md` or explicitly requires i18n).
- **No internal file paths in comments:** reference concepts or public contracts instead of internal file paths — paths in comments drift silently when files move.
- **Validated relative links in Markdown docs:** whenever a Markdown doc references a project file or module (`README.md`, `AGENTS.md`, feature docs, skills), use a relative inline Markdown link instead of a plain-text path so `bonsai check-links` catches moves and deletions. Link key modules/entry points on first mention (avoid repeating the same file link or linking non-file symbols like columns or enums); keep product-only docs (`PRODUCT.md` and `docs/features/*/README.md`) free of internal code paths (linking only to feature `README.md` / `tech.md` docs).
- **Pass only what the receiver reads:** if an object has 4+ fields and the receiver reads fewer than half of them (or if it is a callback bag), pass only the needed fields individually; otherwise passing the object whole is fine. Infrastructure handles (DB connection/context, HTTP client, form/router handle) always pass whole.

```text
// ❌ passing a 6-field object + whole nav bag when the receiver reads 3 fields
renderOrderFace(order, nav)

// ✅ receiver's signature shows exactly what it depends on
renderOrderFace(order.summary, order.item, order.completedAt != null, nav.back, nav.reset)
```
