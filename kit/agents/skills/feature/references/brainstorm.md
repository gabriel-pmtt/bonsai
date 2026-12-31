# Phase 1 — Brainstorm & Design (no code)

Load this file only when designing a feature's flow, rules, or UI before building it (or when reopening a shipped feature for a redesign). **No app code, no schema, no migrations here** — only files inside `work/` under `docs/features/<feature>/` (or its active `NN-<phase>/` subfolder).

**Never pollute `tech.md` with unbuilt ideas (and keep `README.md` strictly product-level).** While brainstorming, write everything into `work/plan.md` (and optional `work/ui/ui.html`). If this is a brand-new feature/phase, `tech.md` doesn't exist yet; if you're reopening a shipped feature/phase, both `README.md` and `tech.md` stay untouched as the live baseline.

The owner thinks visually: a picture shows what's missing faster than a paragraph. Every element on a mockup is a question waiting to be asked.

**Images explore, `work/ui/ui.html` keeps.** Concept images are generated into this chat's own temporary draft folder and shown in chat. Every approved pick is ported into `work/ui/ui.html` using real design tokens ([sync-ui.mts](../scripts/sync-ui.mts)). Later visual tweaks edit `work/ui/ui.html`, never a new image.

## The cycle

```text
1 talk ─► 2 visual round ─► 2b port to work/ui/ui.html ─► 3 harvest ─┐
              ▲                                                       │ (new questions)
              └───────────────────────────────────────────────────────┘
                                            ─► 4 ready for build.md
```

### 1. Talk
Run the Product check (`PRODUCT.md` and `docs/features/<feature>/README.md`, if present). Clarify the problem, who it's for, and what's in/out. Create `work/plan.md` (`Status: brainstorm`) with the Goal as soon as it's clear.

- **Research (optional — ask first):** if the space is unfamiliar, compare 3–5 reference apps solving the same problem, add a short summary of patterns/ideas to `work/plan.md`, and decide together what to adopt or skip.

### 2. Visual round
Generate **one** concept image per round using the `ui-design` skill in `explore` mode (or the harness's built-in image generator if available) with 2–3 distinct concepts. Once `work/ui/ui.html` exists, attach its screenshot as reference so later rounds share the same look. Show the image in chat (absolute path, 1 line per concept) and ask what to keep or change.

**Draft folder:** follow that skill's "Where files go" rules. Run its `start` command once per chat with `<feature>` as the slug, and use the printed `<run-dir>` for every round and support file, screenshots included. Skip its `approve` step: approved picks live in `work/ui/ui.html`. When this chat's visual rounds end, delete only your own `<run-dir>`, after moving out anything you didn't create.

### 2b. Port to `work/ui/ui.html`
Port the owner's pick into `work/ui/ui.html` in the same reply, mapping every color/size/radius to real tokens. Split `ui.html` into two tabs: **Screens** (distinct layouts) and **Components & states** (state variants, sheets, blocks). Render and show it. Full guide: [ui-html.md](ui-html.md).

### 3. Harvest
Walk **every element** of the mockups and list the questions it raises. Ask in **short batches of 3–4 items**, each tagged with `[Phase · Screen / Element]` and a 1-line recommendation, using **approve-by-exception** (owner replies `ok` or lists only exceptions: `2: ...`, `🕓 later`, `❌ no`). Avoid interactive multi-card question widgets.

In the same reply:
- ✅ → add to `## Rules & edge cases` in `work/plan.md` (remember: inside `work/` it means *decided*, not built).
- 🕓 → add to `## Later` in `work/plan.md`.
- ❌ → add a 1-line note under `## Decisions` in `work/plan.md`.

### 4. Ready to build
Before switching to [build.md](build.md), check every decided flow against:
- **Who:** permissions and access rules.
- **States:** empty, loading, full, cancelled, past, error.
- **Undo / Limits:** side effects, undo window, max/min/lengths.

Add the **Execution Map** and step details (per `execution-plan`) to `work/plan.md` (`Status: ready`), then move straight to [build.md](build.md).
