import { describe, expect, it } from "vitest";

import {
  filterUntriagedIssues,
  formatTriageReport,
  parseLookbackDays,
  shortIssueId,
  parseEnvs,
} from "./posthog-triage";

describe("posthog-triage helpers", () => {
  it("normalizes shortIssueId from the random UUIDv7 tail and parses target environments", () => {
    expect(shortIssueId("019A3B4C-5678-7000-8000-abcdef123456")).toBe("abcdef123456");
    expect(shortIssueId("019A3B4C-5678-7000-8000-111111111111")).not.toBe(
      shortIssueId("019A3B4C-5678-7000-8000-222222222222"),
    );
    expect(parseEnvs("")).toEqual(["production", "staging"]);
    expect(parseEnvs("staging, development ")).toEqual(["staging", "development"]);
    expect(parseLookbackDays(undefined)).toBe(7);
    expect(parseLookbackDays("abc")).toBe(7);
    expect(parseLookbackDays("0")).toBe(7);
    expect(parseLookbackDays("-3")).toBe(7);
    expect(parseLookbackDays("14.9")).toBe(14);
  });

  it("filters out issues already linked to a local git branch or commit message", () => {
    const issues = [
      { name: "Error", description: "Already in branch", id: "019a3b4c-0000-7000-8000-aaaaaaaaaaa1" },
      { name: "TypeError", description: "Already in commit", id: "019a3b4c-0000-7000-8000-bbbbbbbbbbb2" },
      { name: "RangeError", description: "Brand new bug", id: "019a3b4c-0000-7000-8000-ccccccccccc3" },
    ];
    const gitRefs = [
      "staging\nfix/posthog-aaaaaaaaaaa1\nmain",
      "fix(mobile): guard crash [posthog-bbbbbbbbbbb2]\n\nRoot cause details",
    ];

    const untriaged = filterUntriagedIssues({ issues, gitRefs });

    expect(untriaged).toHaveLength(1);
    expect(untriaged[0]?.id).toBe("019a3b4c-0000-7000-8000-ccccccccccc3");
  });

  it("formats a markdown triage report with stack trace and matching Wide Event logs", () => {
    const report = formatTriageReport([
      {
        requestLogs: [
          {
            attributes: {},
            severity: "error",
            timestamp: "2026-11-27T02:30:00Z",
            body: "users.completeOnboardingProfile",
          },
        ],
        issue: {
          name: "Error",
          occurrences: 3,
          lastSeen: "2026-11-27T02:30:00Z",
          description: "Simulated inner failure",
          id: "019a3b4c-0000-7000-8000-ccccccccccc3",
        },
        latestEvent: {
          timestamp: "2026-11-27T02:30:00Z",
          frames: ["  at simulateInnerFailure (complete-onboarding-profile.route.ts:62:11)"],
          properties: {
            service: "api",
            requestId: "req_999",
            userPublicId: "usr_abc",
            environment: "production",
            path: "users.completeOnboardingProfile",
          },
        },
      },
    ]);

    expect(report).toMatch(/posthog-ccccccccccc3/);
    expect(report).toMatch(/fix\/posthog-ccccccccccc3/);
    expect(report).toMatch(/simulateInnerFailure/);
    expect(report).toMatch(/req_999/);
  });
});
