# The phase's `work/ui/ui.html`

The approved UI of one feature phase, built from the app's real tokens. Lives at `docs/features/<feature>/work/ui/ui.html` (or `NN-<phase>/work/ui/ui.html`).

## Initialize & sync

Run `node .agents/skills/feature/scripts/sync-ui.mts [--theme <path>] [--icons <path>] <path/to/ui.html>` ([sync-ui.mts](../scripts/sync-ui.mts)) — it creates the file from [ui.template.html](../assets/ui.template.html) when missing and injects the project's theme CSS + icons module when present (defaulting to `packages/ui/theme.css` and `packages/ui/src/icons.ts`, skipped if absent) between the `sync:theme` / `sync:icons` markers (never hand-edit those blocks; re-run whenever tokens or icons change).

## Rules when filling the template

- **Use real token classes only** from the project's synced theme stylesheet so the mockup maps 1:1 to the app's styling tokens. Put missing icons in `SPEC_ICONS` (SVG path) and note any missing token to add at build time.
- **Keep copy in `DATA`** at the top (realistic UI copy in the project's language) and build reusable HTML-string functions under `// Components`.
- **`FLOWS` (Screens tab):** only genuinely distinct screen layouts — never repeat a full phone/viewport just for a scrolled position, a single changed button/badge/toast, a filter state, or a bottom sheet.
- **`COMPONENT_GROUPS` (Components & states tab):** group punctual variations, `SheetPreview(...)` sheets, and reusable page blocks with their states.
- **Status & anchors:** mark unreviewed items `status: "new"` and flip to `"ok"` only on the owner's word. Use anchors `screen-<slug>`, `flow-<slug>`, `c-<slug>` so `work/plan.md` can link to `ui/ui.html#c-<slug>`.
- **Photos:** place small JPGs (≤ 300 KB) in `work/ui/assets/` next to `ui.html`.

## Porting a pick & checking it

List what the owner picked piece by piece, update only those components, and render a screenshot to inspect before showing it in chat (using your installed Chromium/Chrome/Edge binary or Playwright):

```bash
<chromium-or-edge-bin> --headless=new --disable-gpu --hide-scrollbars \
  --virtual-time-budget=12000 --window-size=2700,3400 --screenshot="<run-dir>/ui-shot.png" \
  "file:///<absolute path>/ui.html"
```

`<run-dir>` is this chat's draft folder ([brainstorm.md](brainstorm.md), step 2). Show the screenshot in chat (absolute path); it also serves as the reference image for later rounds.
