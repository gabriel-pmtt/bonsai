// Decides which labeled pull request to review next.
export type PullRequest = {
  isCrossRepository: boolean;
  headRefName: string;
  headRefOid: string;
  number: number;
};

export type CommitStatus = {
  updated_at: string;
  state: string;
};

// Long enough for a large pull request; past it, the review is assumed dead (e.g. the computer was turned off).
const STALE_AFTER_MS = 60 * 60_000;

/** Oldest labeled pull request that isn't already being reviewed. Forks are skipped: their code isn't trusted. */
export function pickPullRequest(args: {
  findStatus: (sha: string) => CommitStatus | undefined;
  pullRequests: PullRequest[];
  now: number;
}) {
  return args.pullRequests
    .filter((pullRequest) => !pullRequest.isCrossRepository)
    .sort((a, b) => a.number - b.number)
    .find((pullRequest) => !isRunning({ now: args.now, status: args.findStatus(pullRequest.headRefOid) }));
}

function isRunning(args: { status: CommitStatus | undefined; now: number }) {
  return args.status?.state === "pending" && args.now - Date.parse(args.status.updated_at) < STALE_AFTER_MS;
}
