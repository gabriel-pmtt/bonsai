# PostHog Error Triage Automation

Investigate active, untriaged PostHog Error Tracking issues and prepare clean local fixes on dedicated Orca worktree branches based on the project's base branch (`<baseBranch>`: `staging` if `origin/staging` exists, else `main`).

> This file is a blueprint/prompt repository for scheduled automations (not synced to consumer projects). Consumer projects run the underlying CLI via `pnpm bonsai-posthog-triage`.

## Orca automation setup

Set `POSTHOG_PERSONAL_API_KEY` (`phx_...`, scopes `error_tracking:read` + `query:read`) and `POSTHOG_PROJECT_ID` in `.env` (or pass `--env-file <path>` / `POSTHOG_ENV_FILE`), then create the scheduled automation (disabled by default until ready for staging/production):

```bash
orca automations create \
  --name "PostHog error triage" \
  --trigger "*/30 * * * *" \
  --precheck "pnpm bonsai-posthog-triage --precheck" \
  --repo name:<your-repo> \
  --base-branch staging \
  --workspace-mode new-per-run \
  --provider antigravity \
  --disabled \
  --prompt "<paste the Automation Prompt below>"
```

Enable when ready via Orca UI or `orca automations edit --id <id> --enabled`.

> Note: deduplication checks local/remote git branches and commit messages for `posthog-<shortId>`. If you discard a fix branch without merging, mark the issue as **Ignored** in PostHog so the next run does not re-triage it.

## Automation Prompt

```markdown
Investigate active, untriaged PostHog Error Tracking issues and prepare a clean local fix on this dedicated Orca worktree branch (`fix/posthog-<shortId>`, branched from `<baseBranch>`: `staging` if `origin/staging` exists, else `main`).

1. Run `pnpm bonsai-posthog-triage --fetch --limit 1` to pull the highest-priority untriaged issue (stack trace + matching `requestId` Wide Event log).
2. If no untriaged issue is returned, stop and report `"Nothing to triage."` without making changes.
3. Locate the exact code path in this repo and identify the root cause. Do not guess — if the root cause is genuinely unclear or requires a product decision, stop and summarize your findings instead of committing a speculative fix.
4. Follow `AGENTS.md` and the matching `docs/bonsai/` conventions to implement the smallest safe fix plus a regression test when appropriate.
5. Run `typecheck`, `lint`, and unit tests for the touched packages (e.g. `pnpm test` or the package's test script).
6. Ensure you are on branch `fix/posthog-<shortId>` (branched from `<baseBranch>`), commit the fix with `[posthog-<shortId>]` in the commit subject and a short root-cause + verification summary in the body, and stop for review in Orca. If running in an Orca worktree, set a readable sidebar label (keeping the kebab-case branch) with `orca worktree set --worktree current --display-name "PostHog: <Short Issue Title>" --json` (using the `ORCA_CLI_COMMAND` env var if set).
7. Never push, never open a PR, and never merge into `staging` or `main` unless explicitly asked.
```
