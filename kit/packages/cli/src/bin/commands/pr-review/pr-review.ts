// `bonsai pr-review` command: finds the caller's next pull request labeled for AI review and opens an agent on it.
// Meant to run on a schedule. It only talks to GitHub, so it spends no tokens when there is nothing to review.
import { type CommitStatus, type PullRequest, pickPullRequest } from "./_private/pick-pull-request";
import { openReviewInOrca } from "./_private/orca-launcher";
import { runGit, runGh } from "./_private/run";

const LABEL = "ai-review";
const CHECK = "AI Review";
const SKILL_PATH = ".agents/skills/pr-review/SKILL.md";

/** Starts at most one review per call. */
export function runPrReview(args: { projectRoot: string; argv: string[] }) {
  const launcher = readFlag(args.argv, "launcher");
  const agent = readFlag(args.argv, "agent");

  if (launcher !== "orca" || !agent) {
    throw new Error("Usage: bonsai pr-review --launcher=orca --agent=<agent-id> [--model=<id>]");
  }

  const cwd = args.projectRoot;
  const pullRequest = pickPullRequest({
    now: Date.now(),
    pullRequests: listLabeledPullRequests(cwd),
    findStatus: (sha) => findCheckStatus({ cwd, sha }),
  });

  if (!pullRequest) {
    console.log("Nothing to review.");
    return;
  }

  setCheck({ cwd, state: "pending", sha: pullRequest.headRefOid, description: "Reviewing..." });

  try {
    runGit(cwd, ["fetch", "origin", pullRequest.headRefName]);
    assertSkillExists({ cwd, sha: pullRequest.headRefOid });

    const worktreePath = openReviewInOrca({
      cwd,
      agent,
      pullRequest,
      title: CHECK,
      model: readFlag(args.argv, "model"),
      prompt: `Use the pr-review skill (${SKILL_PATH}) on pull request #${pullRequest.number}.`,
    });

    console.log(`Started the review of #${pullRequest.number} in ${worktreePath}.`);
  } catch (error) {
    // The label goes too, otherwise a launch that can't work would be retried on every run.
    setCheck({ cwd, state: "error", sha: pullRequest.headRefOid, description: "Could not start the review" });
    runGh(cwd, ["pr", "edit", String(pullRequest.number), "--remove-label", LABEL]);
    throw error;
  }
}

function listLabeledPullRequests(cwd: string) {
  const fields = "number,headRefName,headRefOid,isCrossRepository";
  const output = runGh(cwd, ["pr", "list", "--state", "open", "--author", "@me", "--label", LABEL, "--json", fields]);

  return JSON.parse(output) as PullRequest[];
}

function findCheckStatus(args: { cwd: string; sha: string }) {
  const output = runGh(args.cwd, ["api", `repos/{owner}/{repo}/commits/${args.sha}/status`]);
  const { statuses } = JSON.parse(output) as { statuses: ({ context: string } & CommitStatus)[] };

  return statuses.find((status) => status.context === CHECK);
}

function setCheck(args: { state: "pending" | "error"; description: string; cwd: string; sha: string }) {
  const fields = { context: CHECK, state: args.state, description: args.description };

  runGh(args.cwd, [
    "api",
    `repos/{owner}/{repo}/statuses/${args.sha}`,
    ...Object.entries(fields).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
  ]);
}

// The agent reads the skill from the pull request's own checkout, so an old branch may not have it yet.
function assertSkillExists(args: { cwd: string; sha: string }) {
  try {
    runGit(args.cwd, ["cat-file", "-e", `${args.sha}:${SKILL_PATH}`]);
  } catch {
    throw new Error(`${SKILL_PATH} is missing in this branch. Update it from the base branch and add the label again.`);
  }
}

function readFlag(argv: string[], name: string) {
  const prefix = `--${name}=`;

  return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}
