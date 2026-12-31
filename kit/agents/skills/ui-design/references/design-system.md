# Mode: `system` — Define or evolve `DESIGN.md`

Create or update the project's visual contract (`DESIGN.md` at repo root) and curate `docs/design-refs/` so every UI pass produces consistent, non-generic interfaces.

## 1. Inspect the product & existing assets

1. Read `README.md`, product docs (if any), and key app routes/screens to understand the product, audience, and core workflows.
2. If the project already has UI code, inspect its real tokens (Tailwind config, CSS variables, theme files, UI primitives).
3. If `docs/design-refs/` already exists, read `docs/design-refs/README.md` and inspect the reference images. Briefly flag any weak, generic, or mutually conflicting references.
4. Check if `DESIGN.md` already exists:
   - **Creating from scratch or doing a visual refresh:** default to **Step 2 (Guided reference curation)** unless the user asks to go straight to writing/editing `DESIGN.md`.
   - **Targeted scope change on an existing `DESIGN.md`:** ask whether they want a **direct edit** (go to Step 3) or **guided reference rounds** to explore the new direction (Step 2).

## 2. Guided reference curation (Taste Discovery, 2–3 rounds)

Help the user discover their visual taste by reacting to concrete examples instead of describing abstract adjectives.

### Round 1 — Broad, contrasting directions
Seek the best contemporary work from the start. Look across shipped products and adjacent domains with similar tasks, including design awards and strong studio case studies. Select **3–4 contrasting directions** for their craft. If feedback says they feel dated, broaden the search and raise the bar for selection.

Inspect actual screens beyond the hero shot. Link each source and label the UI shown as shipped, a portfolio concept, or unverified. Give a brief assessment on two separate grounds:

- **Visual craft** — what makes the composition, typography, spacing or color effective?
- **Daily use** — trace a frequent task into secondary screens where available. Check navigation, discoverable actions, readable density with realistic data, and edge states. Neither recency nor awards establish usability.

Say what to borrow, what to avoid and which usability assumptions remain unverified.

Ask the user to react briefly: which ones they liked, which ones they disliked, and one word/phrase on why.

### Round 2 (and Round 3 if needed) — Narrowing down
1. Synthesize the patterns from Round 1 in 2–3 bullets (e.g. *"high density, flat surfaces with hairlines, strong type hierarchy, single muted accent"*).
2. Present **2–3 closer references** aligned with those preferences — covering the product's key screen archetypes (lists, detail views, forms, dashboards).
3. Confirm remaining choices only if still ambiguous: light/dark support, density target, and explicit "never do this" pet peeves.

### Consolidate `docs/design-refs/`
If unsure, offer a quick trial on a representative real screen or short flow with realistic content before settling the direction. When curating references, keep the winning source links, labels and takeaways in `docs/design-refs/README.md`.

## 3. Write or update `DESIGN.md`

Even for direct edits, summarize the proposed direction or changes and why, then get user confirmation before writing. Write `DESIGN.md` at the repo root (keep it short, concrete, and scannable — under ~80 lines):

```markdown
# Design System Contract

## Project requirements
- Brand and theme tokens — <required values or roles, source of truth, supported themes>
- Accessibility and functionality — <required behaviors, capabilities and states>
- Other explicit constraints — <scope and rationale, if any>

## Adaptable guidance
- <desired feel and how type, color, surfaces and spacing support it>
- <how density and emphasis can change with the task>
- Choose layout, grouping, hierarchy, components and interactions freely within the requirements.

## Inspiration
- See `docs/design-refs/README.md` for ideas and trade-offs. Examples illustrate possibilities without prescribing a screen or style.
```

## 4. Impact report (brownfield / updates)

When updating an existing `DESIGN.md` or introducing one to an existing codebase:
1. List the concrete code touchpoints affected (theme/token files, base primitives) — do **not** refactor screens in this mode unless asked.
2. Suggest running `ui-design` in `polish` or `build` mode on priority screens next.
