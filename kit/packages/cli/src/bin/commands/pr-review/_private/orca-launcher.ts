// Opens the review as an Orca chat in one worktree per pull request, nested under the pull request's own worktree.
import type { PullRequest } from "./pick-pull-request";

import { runGit, run } from "./run";

type OrcaWorktree = { branch: string; path: string };

/** Creates the review worktree on the first review and reuses it on the next ones. Returns its path. */
export function openReviewInOrca(args: {
  model: undefined | string;
  pullRequest: PullRequest;
  prompt: string;
  agent: string;
  title: string;
  cwd: string;
}) {
  const name = `ai-review-pr-${args.pullRequest.number}`;
  const repo = `path:${args.cwd}`;
  const { worktrees } = runOrca<{ worktrees: OrcaWorktree[] }>(args.cwd, ["worktree", "list", "--repo", repo]);
  const existing = worktrees.find((worktree) => worktree.branch === `refs/heads/${name}`);
  const agentArgs = [
    ...["--agent", args.agent, "--surface", "chat", "--prompt", args.prompt],
    ...(args.model ? ["--model", args.model] : []),
  ];

  if (existing) {
    if (runGit(existing.path, ["status", "--porcelain"])) throw new Error(`${existing.path} has local changes.`);

    runGit(existing.path, ["checkout", "-B", name, args.pullRequest.headRefOid]);
    runOrca(args.cwd, ["agent", "launch", "--worktree", `path:${existing.path}`, ...agentArgs]);

    return existing.path;
  }

  const parent = worktrees.find((worktree) => worktree.branch === `refs/heads/${args.pullRequest.headRefName}`);
  const { worktree } = runOrca<{ worktree: OrcaWorktree }>(args.cwd, [
    ...["worktree", "create", "--repo", repo, "--name", name, "--branch", name],
    ...["--base-branch", `origin/${args.pullRequest.headRefName}`, "--setup", "skip"],
    ...["--pr", String(args.pullRequest.number)],
    ...(parent ? ["--parent-worktree", `path:${parent.path}`] : ["--no-parent"]),
    ...agentArgs,
  ]);
  const displayName = parent ? args.title : `${args.title} #${args.pullRequest.number}`;

  runOrca(args.cwd, ["worktree", "set", "--worktree", `path:${worktree.path}`, "--display-name", displayName]);

  return worktree.path;
}

function runOrca<T>(cwd: string, argv: string[]) {
  const output = run({ cwd, argv: [...argv, "--json"], command: process.env.ORCA_CLI_COMMAND ?? "orca" });

  return (JSON.parse(output) as { result: T }).result;
}
