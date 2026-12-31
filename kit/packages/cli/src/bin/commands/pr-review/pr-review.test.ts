import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { type PullRequest, pickPullRequest } from "./_private/pick-pull-request";
import { runPrReview } from "./pr-review";
import { run } from "./_private/run";

vi.mock("./_private/run", () => {
  const run = vi.fn();

  return {
    run,
    runGh: (cwd: string, argv: string[]) => run({ cwd, argv, command: "gh" }) as string,
    runGit: (cwd: string, argv: string[]) => run({ cwd, argv, command: "git" }) as string,
  };
});

const NOW = Date.parse("2026-01-10T12:00:00Z");

function pullRequest(number: number, overrides: Partial<PullRequest> = {}): PullRequest {
  return { number, isCrossRepository: false, headRefOid: `sha-${number}`, headRefName: `branch-${number}`, ...overrides };
}

describe("pickPullRequest", () => {
  it("returns the oldest labeled pull request and nothing when there is none", () => {
    const findStatus = () => undefined;

    expect(pickPullRequest({ now: NOW, findStatus, pullRequests: [pullRequest(9), pullRequest(4)] })?.number).toBe(4);
    expect(pickPullRequest({ now: NOW, findStatus, pullRequests: [] })).toBeUndefined();
  });

  it("never picks a pull request from a fork", () => {
    const pullRequests = [pullRequest(4, { isCrossRepository: true })];

    expect(pickPullRequest({ now: NOW, pullRequests, findStatus: () => undefined })).toBeUndefined();
  });

  it("skips a pull request being reviewed and moves on to the next one", () => {
    const picked = pickPullRequest({
      now: NOW,
      pullRequests: [pullRequest(4), pullRequest(9)],
      findStatus: (sha) => (sha === "sha-4" ? { state: "pending", updated_at: "2026-01-10T11:30:00Z" } : undefined),
    });

    expect(picked?.number).toBe(9);
  });

  it("picks again when the review died or when a finished one was asked for again", () => {
    const pick = (state: string, updated_at: string) =>
      pickPullRequest({ now: NOW, pullRequests: [pullRequest(4)], findStatus: () => ({ state, updated_at }) })?.number;

    expect(pick("pending", "2026-01-10T10:59:00Z")).toBe(4);
    expect(pick("success", "2026-01-10T11:59:00Z")).toBe(4);
  });
});

const PROJECT = "/repo";
const labeled = pullRequest(12, { headRefName: "add-orders" });

/** Answers each external command by its first words and records every call. */
function stubCommands(answers: Record<string, unknown>) {
  const calls: string[] = [];

  vi.mocked(run).mockImplementation(({ argv, command }) => {
    const call = [command, ...argv].join(" ");
    const key = Object.keys(answers).find((prefix) => call.startsWith(prefix));
    const answer = key === undefined ? "" : answers[key];

    calls.push(call);
    if (answer instanceof Error) throw answer;

    return typeof answer === "string" ? answer : JSON.stringify(answer);
  });

  return calls;
}

const github = {
  "gh pr list": [labeled],
  "gh api repos/{owner}/{repo}/commits/": { statuses: [] },
};

const argv = ["--launcher=orca", "--agent=antigravity"];

describe("runPrReview", () => {
  beforeEach(() => {
    vi.stubEnv("ORCA_CLI_COMMAND", "orca");
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does nothing beyond asking GitHub when no pull request is labeled", () => {
    const calls = stubCommands({ "gh pr list": [] });

    runPrReview({ argv, projectRoot: PROJECT });

    expect(calls).toHaveLength(1);
  });

  it("opens the first review as a chat nested under the pull request's worktree", () => {
    const calls = stubCommands({
      ...github,
      "orca worktree set": { result: {} },
      "orca worktree list": { result: { worktrees: [{ path: "/wt/orders", branch: "refs/heads/add-orders" }] } },
      "orca worktree create": { result: { worktree: { path: "/wt/review", branch: "refs/heads/ai-review-pr-12" } } },
    });

    runPrReview({ argv, projectRoot: PROJECT });

    const create = calls.find((call) => call.startsWith("orca worktree create"));
    expect(create).toContain("--parent-worktree path:/wt/orders");
    expect(create).toContain("--agent antigravity --surface chat");
    expect(create).toContain("on pull request #12.");
    expect(calls.filter((call) => call.includes("state=pending"))).toHaveLength(1);
    expect(calls.some((call) => call.includes("--remove-label"))).toBe(false);
  });

  it("reuses the review worktree at the new commit", () => {
    const calls = stubCommands({
      ...github,
      "orca agent launch": { result: {} },
      "orca worktree list": { result: { worktrees: [{ path: "/wt/review", branch: "refs/heads/ai-review-pr-12" }] } },
    });

    runPrReview({ argv, projectRoot: PROJECT });

    expect(calls).toContain("git checkout -B ai-review-pr-12 sha-12");
    expect(calls.some((call) => call.startsWith("orca worktree create"))).toBe(false);
    expect(calls.some((call) => call.startsWith("orca agent launch --worktree path:/wt/review"))).toBe(true);
  });

  it("reports the error and removes the label when the review can't start", () => {
    const calls = stubCommands({ ...github, "orca worktree list": new Error("Orca is not running") });

    expect(() => runPrReview({ argv, projectRoot: PROJECT })).toThrow("Orca is not running");
    expect(calls.some((call) => call.includes("state=error"))).toBe(true);
    expect(calls).toContain("gh pr edit 12 --remove-label ai-review");
  });

  it("requires a launcher and an agent", () => {
    expect(() => runPrReview({ projectRoot: PROJECT, argv: ["--launcher=orca"] })).toThrow("Usage:");
  });
});
