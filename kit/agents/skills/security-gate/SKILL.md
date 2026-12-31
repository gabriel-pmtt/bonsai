---
name: security-gate
description: Security review of specified files or folders, tracing each entry point to find exploitable flaws. Use for changes to auth, permissions, payments, uploads, webhooks, or personal data, and before a production release — not for general bugs or conventions (that is review-gate).
---

# Security gate — trace, triage, fix

Answers one question for the files or folders passed by the caller (if none were given, ask what to review): **how could someone abuse this?** Never commit as part of the gate.

**Every finding names the attacker, the steps, and the gain.** If one of the three is missing, it is not a finding.

## 1. The free checks first

- **Vulnerable dependencies:** when the manifest or lockfile changed, or before a release, run the package manager's audit (e.g. `pnpm audit --prod`). Report only advisories that production code can reach.
- **Committed secrets:** search the files in scope for keys, tokens, and passwords, and check that no `.env` file is tracked. Never print a secret's value: name the file and line. A committed secret must be rotated, even after it is removed.

## 2. The reviewer

Spawn one [`security-reviewer`](references/security-reviewer.md) with:

- the files in scope (noting new files and changed lines/symbols);
- the doc paths of every matching row in the project's `AGENTS.md` `Path → Docs` table;
- matching entries from `docs/bonsai/rejected.md` (if present) as its "Don't flag" list.

Past ~12 entry points, split it by area.

## 3. Triage: you are the filter

Try to refute each finding first: open the code on its path and look for the guard the reviewer may have missed (middleware, schema, query filter, database constraint, framework default).

| Finding | Fix now | Ask | Drop |
| --- | --- | --- | --- |
| **Exploitable** (attacker, steps, and gain are clear) | The fix is local | The fix changes a flow, or needs infrastructure or a product decision | A guard already blocks it |
| **Hardening** (no attack today) | Never | Cheap, and protects something sensitive | Generic best practice |

An exploitable flaw in code that didn't change is always **Ask**.

## 4. Re-verify after fixes

Re-run typecheck, lint, and relevant tests. For each fix, walk the attack steps again and confirm they now fail, then check that legitimate users can still do the same action.

## 5. Report

In the user's language: one header line, then a numbered list (never a wide table) in two sections, omitting an empty one. Every file is a markdown link with its line.

````markdown
### 🔒 Security · <what was checked>
3 entry points · ✅ 1 fixed · ❓ 1 to decide

#### ✅ Fixed
**1. [get-order.ts:12](…#L12)** — Any signed-in user could read another user's order by its `publicId` → the query now filters by `ctx.userId`.

#### ❓ To decide
**2. [request-code.ts:20](…#L20)** — Anyone can trigger unlimited emails to any address, at our cost → needs a rate limit per IP and address · **Recommendation:** ✅ yes
````

- With no findings, say so in one line, with the entry points that were traced.
- Order by gain to the attacker, highest first.
- Wait for the answer to the **To decide** items. When the user accepts a risk on purpose, add one line to `docs/bonsai/rejected.md` (`area — what not to flag — why`).
