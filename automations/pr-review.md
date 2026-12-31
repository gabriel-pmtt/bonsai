# PR Review Automation

AI review of a project's pull requests, started by a label. For projects that use the kit; the rules of the review live in the [`pr-review`](../kit/agents/skills/pr-review/SKILL.md) skill.

## How it works

1. You add the `ai-review` label to one of your open pull requests.
2. A schedule on your computer runs `bonsai pr-review`. It only asks GitHub for labeled pull requests, so nothing is spent when there are none.
3. It marks the `AI Review` check as pending and opens an agent chat on the pull request's code.
4. The agent posts one comment, sets the check, and removes the label.

New commits never start a review: add the label again when you want another one. The agent follows up on its earlier findings.

- **Your computer must be on.** Labels added while it's off are picked up later.
- **Only your own pull requests** are reviewed, and never forks.
- A review that never finishes can be started again after one hour, if the label is still there.
- The check only warns, unless the repository's branch protection requires it.

Without a schedule, ask any agent to "review PR 12": the skill does the same from any chat.

## Setup

1. Sync the `pr-review` and `review-gate` skills in the project and merge them into the base branch.
2. Sign in to the GitHub CLI (`gh auth login`).
3. Create the label:

```bash
gh label create ai-review --description "Ask for an AI review"
```

### Schedule with Orca

Run it from the project's main checkout:

```powershell
orca automations create `
  --name "AI Review" `
  --trigger "*/5 * * * *" `
  --workspace path:<project-path> `
  --provider antigravity `
  --precheck "pnpm bonsai pr-review --launcher=orca --agent=antigravity" `
  --precheck-timeout 180 `
  --prompt "Reviews are started by this automation's precheck. Do nothing and stop."
```

- The precheck opens the review itself, so every run shows as `skipped_precheck` in the history. That is expected.
- Each pull request gets one worktree, nested under the pull request's own worktree and reused by the next reviews.
- Pass `--model=<id>` to the command to choose the model; otherwise the agent's default is used.

### Other apps

Only the launcher is specific to Orca. In another app, schedule an agent with the prompt "Use the `pr-review` skill on pull request #N", or add a launcher to the command.
