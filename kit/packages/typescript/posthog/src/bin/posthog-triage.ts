// Queries PostHog Error Tracking for active, untriaged issues so an Orca automation can wake up
// only when a real unexpected error arrives (`--precheck`) and fetch full context (`--fetch`).
//   pnpm bonsai-posthog-triage --precheck
//   pnpm bonsai-posthog-triage --fetch --limit 1
//   pnpm bonsai-posthog-triage --precheck --envs development

import { type ExecFileSyncOptionsWithStringEncoding, execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const DEFAULT_APP_HOST = "https://us.posthog.com";
const DEFAULT_ENVS = ["production", "staging"];
const DEFAULT_LOOKBACK_DAYS = 7;
const REQUEST_TIMEOUT_MS = 15_000;

export type PostHogIssue = {
  occurrences?: number;
  description?: string;
  lastSeen?: string;
  name?: string;
  id: string;
};

export type TriageEntry = {
  latestEvent: {
    properties: Record<string, unknown>;
    timestamp: string;
    frames: string[];
  } | null;
  requestLogs: {
    attributes: unknown;
    timestamp: string;
    severity: string;
    body: string;
  }[];
  issue: PostHogIssue;
};

// PostHog issue IDs are UUIDv7 (timestamp prefix, random tail), so slice from the tail to avoid 65s collisions.
export function shortIssueId(id: string) {
  return String(id).replace(/-/g, "").slice(-12).toLowerCase();
}

export function parseEnvs(raw: undefined | string) {
  const list = String(raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return list.length > 0 ? list : DEFAULT_ENVS;
}

export function filterUntriagedIssues(args: { issues: PostHogIssue[]; gitRefs: string[] }) {
  const haystack = args.gitRefs.join("\n").toLowerCase();

  return args.issues.filter((issue) => {
    const tag = `posthog-${shortIssueId(issue.id)}`;

    return !haystack.includes(tag);
  });
}

export function formatTriageReport(entries: TriageEntry[]) {
  return entries
    .map((entry) => {
      const shortId = shortIssueId(entry.issue.id);
      const lines = [
        `## PostHog Issue \`posthog-${shortId}\``,
        `- **Issue ID:** \`${entry.issue.id}\``,
        `- **Title:** ${entry.issue.name ?? "Error"}: ${entry.issue.description ?? "(no message)"}`,
        `- **Occurrences:** ${entry.issue.occurrences ?? "?"} · **Last seen:** ${entry.issue.lastSeen ?? "unknown"}`,
        `- **Branch name:** \`fix/posthog-${shortId}\``,
      ];

      if (entry.latestEvent) {
        const props = entry.latestEvent.properties;
        lines.push(
          `- **Context:** env=\`${String(props.environment ?? "?")}\` · service=\`${String(props.service ?? "?")}\` · path=\`${String(props.path ?? props.route ?? "?")}\` · requestId=\`${String(props.requestId ?? "none")}\` · userPublicId=\`${String(props.userPublicId ?? "anonymous")}\``,
        );

        if (entry.latestEvent.frames.length > 0) {
          lines.push("", "### Stack trace (top frames)", "```text", ...entry.latestEvent.frames, "```");
        }
      }

      if (entry.requestLogs.length > 0) {
        lines.push(
          "",
          "### Matching Wide Event logs (`requestId`)",
          "```json",
          JSON.stringify(entry.requestLogs, null, 2),
          "```",
        );
      }

      return lines.join("\n");
    })
    .join("\n\n---\n\n");
}

/** Parses `POSTHOG_TRIAGE_LOOKBACK_DAYS`, falling back to the default when missing, non-numeric, or non-positive. */
export function parseLookbackDays(raw: undefined | string) {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : DEFAULT_LOOKBACK_DAYS;
}

export async function runPosthogTriage(argv: string[]) {
  const cli = parseCliArgs(argv);
  const envFile = cli.envFile ?? process.env.POSTHOG_ENV_FILE ?? ".env";

  loadLocalEnvFile(resolve(envFile));
  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  const projectId = process.env.POSTHOG_PROJECT_ID?.trim();
  const host = (process.env.POSTHOG_APP_HOST?.trim() || DEFAULT_APP_HOST).replace(/\/+$/, "");

  if (!apiKey || !projectId) {
    console.error("Missing POSTHOG_PERSONAL_API_KEY or POSTHOG_PROJECT_ID.");
    process.exit(2);
  }

  const envs = parseEnvs(cli.envs ?? process.env.POSTHOG_TRIAGE_ENVS);
  const lookbackDays = parseLookbackDays(process.env.POSTHOG_TRIAGE_LOOKBACK_DAYS);

  const issues = await fetchActiveIssues({ host, envs, apiKey, projectId, lookbackDays });
  const gitRefs = listTriagedGitRefs();
  const untriaged = filterUntriagedIssues({ issues, gitRefs });

  if (cli.mode === "precheck") {
    if (untriaged.length === 0) {
      console.log(`No untriaged PostHog issues in [${envs.join(", ")}].`);
      process.exit(1);
    }

    console.log(`Found ${untriaged.length} untriaged PostHog issue(s) in [${envs.join(", ")}]:`);

    for (const issue of untriaged.slice(0, 5)) {
      console.log(
        `- posthog-${shortIssueId(issue.id)}: ${issue.name ?? "Error"} — ${issue.description ?? ""} (${issue.occurrences ?? "?"}x)`,
      );
    }

    process.exit(0);
  }

  const selected = untriaged.slice(0, cli.limit);

  if (selected.length === 0) {
    console.log("No untriaged PostHog issues to investigate.");
    process.exit(0);
  }

  const entries: TriageEntry[] = [];

  for (const issue of selected) {
    const latestEvent = await fetchLatestExceptionEvent({ host, envs, apiKey, projectId, issueId: issue.id });
    const requestId = latestEvent?.properties?.requestId;
    const requestLogs =
      typeof requestId === "string" && requestId
        ? await fetchLogsByRequestId({ host, apiKey, projectId, requestId })
        : [];

    entries.push({ issue, latestEvent, requestLogs });
  }

  console.log(formatTriageReport(entries));
}

function parseCliArgs(argv: string[]) {
  let mode: "precheck" | "fetch" = "precheck";
  let limit = 1;
  let envs: undefined | string;
  let envFile: undefined | string;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--fetch") mode = "fetch";
    else if (arg === "--precheck") mode = "precheck";
    else if (arg === "--limit" && argv[i + 1]) {
      limit = Math.max(1, Number(argv[i + 1]) || 1);
      i += 1;
    } else if (arg === "--envs" && argv[i + 1]) {
      envs = argv[i + 1];
      i += 1;
    } else if (arg === "--env-file" && argv[i + 1]) {
      envFile = argv[i + 1];
      i += 1;
    }
  }

  return { mode, envs, limit, envFile };
}

function loadLocalEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;

  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");

    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");

    if (!(key in process.env)) process.env[key] = value;
  }
}

async function posthogQuery(args: { query: Record<string, unknown>; projectId: string; apiKey: string; host: string; }) {
  const response = await fetch(`${args.host}/api/projects/${args.projectId}/query/`, {
    method: "POST",
    body: JSON.stringify({ query: args.query }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${args.apiKey}`,
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`PostHog query failed (${response.status}): ${body.slice(0, 300)}`);
  }

  return (await response.json()) as { results?: unknown[] };
}

async function fetchActiveIssues(args: {
  lookbackDays: number;
  projectId: string;
  apiKey: string;
  envs: string[];
  host: string;
}) {
  const data = await posthogQuery({
    host: args.host,
    apiKey: args.apiKey,
    projectId: args.projectId,
    query: {
      limit: 20,
      status: "active",
      volumeResolution: 0,
      orderBy: "last_seen",
      orderDirection: "DESC",
      kind: "ErrorTrackingQuery",
      dateRange: { date_from: `-${args.lookbackDays}d` },
      filterGroup: {
        type: "AND",
        values: [
          {
            type: "AND",
            values: [
              {
                type: "event",
                value: args.envs,
                operator: "exact",
                key: "environment",
              },
            ],
          },
        ],
      },
    },
  });

  const rows = Array.isArray(data.results) ? data.results : [];

  return rows.map((raw) => {
    const row = raw as {
      aggregations?: { occurrences?: number };
      description?: string;
      last_seen?: string;
      name?: string;
      id: string;
    };

    return {
      id: row.id,
      name: row.name,
      lastSeen: row.last_seen,
      description: row.description,
      occurrences: row.aggregations?.occurrences,
    };
  });
}

function escapeHogQlString(value: string) {
  return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function fetchLatestExceptionEvent(args: {
  projectId: string;
  issueId: string;
  apiKey: string;
  envs: string[];
  host: string;
}) {
  const safeIssueId = escapeHogQlString(args.issueId);
  const envList = args.envs.map((env) => `'${escapeHogQlString(env)}'`).join(", ");

  const data = await posthogQuery({
    host: args.host,
    apiKey: args.apiKey,
    projectId: args.projectId,
    query: {
      kind: "HogQLQuery",
      query: `SELECT timestamp, properties FROM events WHERE event = '$exception' AND properties.$exception_issue_id = '${safeIssueId}' AND properties.environment IN (${envList}) ORDER BY timestamp DESC LIMIT 1`,
    },
  });

  const row = data.results?.[0] as [string, unknown] | undefined;

  if (!row) return null;

  const props = (typeof row[1] === "string" ? JSON.parse(row[1]) : (row[1] ?? {})) as Record<string, unknown>;
  const frames = extractStackFrames(props.$exception_list);

  return { frames, timestamp: row[0], properties: props };
}

function extractStackFrames(exceptionList: unknown) {
  if (!Array.isArray(exceptionList)) return [];

  const frames: string[] = [];

  for (const item of exceptionList) {
    const rawFrames = (item as { stacktrace?: { frames?: unknown[] } })?.stacktrace?.frames;

    if (!Array.isArray(rawFrames)) continue;

    for (const rawFrame of rawFrames.slice(-12).reverse()) {
      const frame = rawFrame as {
        resolved_name?: string;
        filename?: string;
        function?: string;
        source?: string;
        lineno?: number;
        colno?: number;
      };
      const file = frame.source || frame.resolved_name || frame.filename || "?";
      const fn = frame.function || "<anonymous>";
      const line = frame.lineno ? `:${frame.lineno}${frame.colno ? `:${frame.colno}` : ""}` : "";
      frames.push(`  at ${fn} (${file}${line})`);
    }
  }

  return frames;
}

async function fetchLogsByRequestId(args: {
  requestId: string;
  projectId: string;
  apiKey: string;
  host: string;
}) {
  const safeRequestId = escapeHogQlString(args.requestId);

  try {
    const data = await posthogQuery({
      host: args.host,
      apiKey: args.apiKey,
      projectId: args.projectId,
      query: {
        kind: "HogQLQuery",
        query: `SELECT timestamp, severity_text, body, attributes FROM logs WHERE attributes['requestId'] = '${safeRequestId}' ORDER BY timestamp ASC LIMIT 10`,
      },
    });

    return (data.results ?? []).map((raw) => {
      const row = raw as [string, string, string, unknown];

      return {
        body: row[2],
        severity: row[1],
        timestamp: row[0],
        attributes: row[3],
      };
    });
  } catch {
    return [];
  }
}

function listTriagedGitRefs() {
  const options: ExecFileSyncOptionsWithStringEncoding = {
    encoding: "utf8",
    timeout: REQUEST_TIMEOUT_MS,
    stdio: ["ignore", "pipe", "pipe"],
  };
  const branches = execFileSync("git", ["branch", "-a", "--format=%(refname:short)"], options);
  const commits = execFileSync("git", ["log", "--all", "--grep=posthog-", "--format=%s%n%b", "-n", "200"], options);

  return [branches, commits].filter(Boolean);
}
