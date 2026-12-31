# Using Bonsai

[← README](../README.md)

How to add Bonsai to a project, keep it updated, and check it in CI. To see what you can add, browse the [skills](skills.md) and [packages](packages.md).

## Add it to a project

### With your AI agent

Paste this in the project:

```text
Set up Bonsai in this project:
1. Look at our stack. Install @bonsai-dev/cli and only the @bonsai-dev packages that would help us, then run `pnpm bonsai sync`.
2. Find the synced skill for first-time setup and follow it. Only diagnose the existing code, don't migrate it.
3. List any helpers of ours that the installed packages could replace.
Don't refactor application code. Stop with a complete list, so I can choose what to migrate.
```

### By hand

1. **Install the CLI**, plus any packages you want:
   ```bash
   pnpm add -D @bonsai-dev/cli
   pnpm add @bonsai-dev/<package>
   ```

2. **Sync.** The first run detects your stack and creates `bonsai.json`:
   ```bash
   pnpm bonsai sync
   ```
   Skills go to `.agents/` and conventions go to `docs/bonsai/`. Commit both, so every teammate and AI tool can read them.

3. **Protect the synced files.** This hook blocks commits that edit them by hand:
   ```bash
   pnpm bonsai install-hook
   ```

4. **Ignore the local state** by adding this to `.gitignore`:
   ```text
   .agents/.state/
   ```

5. **Tell your agents about it** by adding this to `AGENTS.md`:
   ```markdown
   - **Bonsai:** skills live in `.agents/` and conventions in `docs/bonsai/`. Both are synced, so never edit them by hand. Rules this project chose not to follow go in `docs/bonsai/rejected.md`.
   ```
   Then list which conventions apply to each folder of the project, so agents know what to read.

6. **Turn on the lint rules** if you installed the [ESLint package](packages.md#foundation). Add its presets to your ESLint config, where you control the folders and overrides.

In an existing project, start with new and changed code. Older code can wait.

## Choose what to sync

Edit `bonsai.json` to add or remove skills and docs, then sync again. Your editor suggests the available options.

```json
{
  "$schema": "./node_modules/@bonsai-dev/cli/schema.json",
  "skills": ["<skill>"],
  "docs": ["<folder-or-file>"]
}
```

Choosing a folder also brings the general docs above it. When you install a new package, the next sync adds its docs.

## Update

```bash
pnpm update "@bonsai-dev/*"
pnpm bonsai sync
```

Each package has its own version. If conventions changed, ask your agent to use the Bonsai skill for updates: it fixes the simple breakages and lists the rest.

## Keep it in shape

| Check | What it catches |
| --- | --- |
| `pnpm bonsai check` | synced files that are missing, edited or unexpected |
| `pnpm bonsai check-links` | Markdown links to files that don't exist |
| `pnpm bonsai gate-guard` | an agent trying to finish while lint or types are broken; after three blocks it lets go, so the agent never gets stuck |

You don't run `gate-guard` yourself: the agent runs it when it's about to finish. The synced hook already does this in Antigravity. In Claude Code, add `pnpm bonsai gate-guard --harness=claude` as a stop hook.

### In CI

Run the checks on every pull request with a GitHub Actions workflow. Keep only the scripts your project has:

```yaml
name: CI
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4 # reads the version from "packageManager" in package.json
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm bonsai check
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm test
      - run: pnpm build
```

### AI reviews

Ask any agent to "review PR 12", or [start a review by adding a label](../automations/pr-review.md) to the pull request.
