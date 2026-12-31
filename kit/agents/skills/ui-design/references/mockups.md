# Mode: `explore` — Visual mockup concepts (before code)

Explore visual directions with concept images (and optional HTML refinement) and stop once a direction is approved.

Files here:
- [image-prompt.md](image-prompt.md) + [generate.mts](../scripts/generate.mts) — draws one concepts image via `codex exec` (or use the harness's built-in `image-generator` if available).
- [mockups.mts](../scripts/mockups.mts) — creates this chat's draft folder (`start`) and keeps the owner's pick (`approve`).

## Where files go

```text
.tmp/ui-mockups/          # temporary and gitignored
  approved/<screen-slug>/ # only what the owner picked
  drafts/<run-id>/        # everything one chat makes for one screen
```

- **Start from zero:** never open, list or imitate drafts from other chats or approved screens, unless the owner asks or points to one.
- **Stay in your draft:** every file you create goes in your own `<run-dir>`, including scripts, contact sheets and test screenshots. Leave nothing loose in `.tmp/`.

## 1. Scope & context

Infer from the request or clarify in 1 line:
1. **Platform & target:** e.g. `Mobile` or `Web`, full screen or one region (card, sheet, header), and how many concepts (`3` by default, max `4`).
2. **Current state (optional):** only if redesigning an existing screen and you haven't seen it yet, inspect or capture today's screen so you can identify what works and what to reconsider in `REDESIGN` (never attach today's screenshot to the image generator — it repaints the same layout).

## 2. Generate concepts

Create this chat's draft folder, once per screen, and use the path it prints as `<run-dir>`:

```bash
node .agents/skills/ui-design/scripts/mockups.mts start <screen-slug>
```

1. Fill [image-prompt.md](image-prompt.md) directly into `<run-dir>/concepts.txt` using the project's `DESIGN.md` / theme tokens and real copy.
2. Generate **one** image with 2–4 distinct concepts:
   ```bash
   node .agents/skills/ui-design/scripts/generate.mts <run-dir> concepts <run-dir>/concepts.txt landscape [refs…]
   ```
3. Inspect `<run-dir>/concepts.png`, show it in chat with its absolute path + 1 line per concept, and ask which direction to pick or adjust.

## 3. Refine the pick (optional)

Never generate a second concept image just for tweaks. Refine the pick at real token sizes in `<run-dir>/index.html`. Update it in place and show each revision until approved. Keep required local files in `assets/` beside it and use relative paths. When the `feature` skill is synced, you can use its `ui-html.md` guide and `sync-ui.mts` helper for token-synced HTML.

## 4. Finalize after approval

1. **Check the pick.** For HTML, open `<run-dir>/index.html` in a browser, verify assets load and interactions work, and delete unused files from `assets/`. For an image-only approval, crop the image to the approved concept if it shows several.
2. **Protect what isn't yours to delete.** `approve` deletes the rest of the draft. First move out user files, unrelated work, alternatives the owner asked to keep (with their dependencies) and anything of uncertain ownership, and tell the owner where they are.
3. **Move the pick** (`index.html` + `assets/`, or only the image when you pass its path):
   ```bash
   node .agents/skills/ui-design/scripts/mockups.mts approve <run-dir> <screen-slug> [image]
   ```
   If the screen already has an approved version, ask the owner before adding `--replace`. Report loose files it warns about; don't delete them.
4. Link the approved file it prints in the reply. It stays there until the screen is built (`build` mode).
