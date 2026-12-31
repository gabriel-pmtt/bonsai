---
name: feature
description: End-to-end feature lifecycle in docs/features/ — brainstorming, phased builds, reopening, and living product (README.md) & technical (tech.md) docs. Use when speccing, planning, building, or iterating on a feature, or on /feature.
---

# Feature — from brainstorm to shipped code in one folder

Every feature lives in **one folder** under `docs/features/<feature>/`. Talk to the user in their language, plainly and briefly. Code, comments, and docs stay in English; UI copy uses the project's configured language.

## Documentation architecture

1. **`PRODUCT.md`** *(optional, repo root)* — High-level product vision, platform & access rules, product principles, a lean **Product areas** table linking straight to `docs/features/<area>/README.md` (no Status column), **Uncommitted ideas**, and **Open** questions. Abstract English concepts only.
2. **`docs/features/<feature>/`** — Strict **Product vs. Technical** split using one unambiguous filename rule, plus a temporary `work/` folder while brainstorming, building, or reopening:
   - **`README.md`** = **always 100% product** (human-readable overview, status, roadmap at a glance, key product decisions, and links to technical docs — zero code identifiers, enums, route paths, table names, or internal file paths).
   - **`tech.md`** = **always 100% technical** (only what exists in code today: flow, how it works, key rules, data model, where it lives, technical decisions).

## Folder layout

```text
PRODUCT.md                           # Optional repo-root vision, principles, Product areas table, Uncommitted ideas, Open
docs/features/<feature>/
├── README.md                        # ALWAYS 100% product (overview, status, roadmap, key decisions, links to tech.md)
├── tech.md                          # Single-phase feature: ALWAYS 100% technical (what exists in code today)
├── 01-<done-phase>/                 # Multi-phase feature: keeps context & tokens small per phase
│   └── tech.md                      # Done! Living technical docs only (no work/ folder)
├── 02-<active-phase>/
│   ├── tech.md                      # Living technical docs of what exists in code today
│   └── work/                        # Everything temporary — deleted on close
│       ├── plan.md                  # Single working doc: Goal, decided rules, Execution Map, Later
│       └── ui/                      # Optional: approved ui.html + assets/
└── 03-<next-phase>.md               # Optional 1-paragraph sketch for an unstarted future phase
```

- **Flat vs. phased:** Single-phase features stay flat (`docs/features/<feature>/README.md` + `tech.md` + `work/plan.md`). Multi-phase features keep the product `README.md` at the feature root and number every phase (`01-`, `02-`, `03-`) so each phase has its own small `tech.md` and `work/plan.md` (lower token cost).
- **Strict split:**
  - **`README.md`** = **100% product** (updated when scope, maturity, or product decisions change; zero code identifiers, enums, route paths, table names, or internal file paths).
  - **`tech.md`** = **100% technical, only what exists in code today**. Created on the first shipped step, rewritten in place (never change notes or pending steps).
  - **`work/plan.md`** = **only what is not shipped yet** (Goal, decided rules/edge cases, Execution Map, deferred ideas). Delete `work/` completely once all steps are done.

## Choose your mode (load on demand)

- **If the prompt already specifies the mode or intent** (`brainstorm`, `build`, or `reopen`), **enter that mode immediately without asking**.
- **If invoked bare without a clear mode** (e.g. `/feature`), **ask the user concisely before starting** which mode they want (`brainstorm`, `build`, or `reopen`) and for which feature.

Before starting a new feature, check `PRODUCT.md` and `docs/features/<feature>/README.md` (if present) for conflicts.

| Mode | Situation | Read next |
| --- | --- | --- |
| **`brainstorm`** | Flow, rules, or UI are still open ("let's think / sketch") | [brainstorm.md](references/brainstorm.md) — visual rounds, harvesting rules into `work/plan.md` (no code) |
| **`build`** | Ready to plan or build step by step (or resuming `work/plan.md`) | [build.md](references/build.md) — `work/plan.md`, step-by-step build, commit, living `tech.md` & `README.md` updates |
| **`reopen`** | Reopening a shipped feature/phase for a redesign or new flow | [build.md](references/build.md) — keeps `README.md` and `tech.md` as live baseline, recreates `work/plan.md` beside `tech.md` |

## `PRODUCT.md` target shape *(optional, repo root)*

```markdown
# <Product Name>

> One-line product vision.

## Platform & access rules
- High-level platform scope and role/access boundaries.

## Product principles
- 3–6 durable product principles that guide trade-offs.

## Product areas
| Area | What it offers | Doc |
| --- | --- | --- |
| Orders | Create, track, and fulfill orders | [orders](docs/features/orders/README.md) |

## Uncommitted ideas
- Cross-area or raw ideas not yet assigned to a feature.

## Open
- Unresolved cross-area product questions.
```

> Never add a `Status` column to the **Product areas** table — status lives in each feature's `README.md` so `PRODUCT.md` never needs status syncing.

## Product `README.md` target shape *(100% product)*

Zero code identifiers, enums, route paths, table names, or internal file paths.

```markdown
# <Feature Name>

> One-line summary of what this feature gives the user.

**Status:** 🟢 Mobile built · 🔜 Web next

## What it is
1–2 concise paragraphs explaining the feature in plain user terms.
*(Add a short table only when the feature has distinct tiers or roles.)*

## Roadmap at a glance
<!-- Multi-phase only: compact ASCII phase trail -->
01 Core ✅ ─► 02 Web 🔜 ─► 03 Automation 🕓

### ✅ Built
- Shipped user-facing capability.

### 🔜 Next
- Active or next-up capability.

### 🕓 Planned
- Decided future capability.

### 💭 Exploring
- Uncommitted idea within this area.
*(Omit any empty status section.)*

## Key decisions
- 3–6 high-level product decisions and their WHY.

## Phases (technical docs)
<!-- Multi-phase: compact table linking each phase's tech.md -->
| Phase | Status | What it covers |
| --- | --- | --- |
| [01 — Core](01-core/tech.md) | ✅ Built | Short summary of scope |
| [02 — Web](02-web/tech.md) | 🔜 Next | Short summary of scope |

<!-- Single-phase: replace the table above with a direct link to [tech.md](tech.md). -->
```

## Technical `tech.md` target shape *(~60–90 lines, 100% technical)*

```markdown
# <Feature or Phase>

[← <feature>](../README.md) *(phased features; use `./README.md` for single-phase)*

## Goal
2–3 sentences: what it does for the user and why.

## The flow
Compact ASCII map of screens/states currently in the app.

## How it works
Short bullets covering the main pillars of behavior (link key modules/entry points with relative Markdown links on first mention; never leave plain-text file paths).

## Key rules
| Rule | Detail | Backend | Frontend |
| --- | --- | --- | --- |
| ... | Business rules, permissions, limits not obvious from code | Entry file or `—` | Entry folder or `—` |

## Data model *(only when it owns tables/columns)*
| Table / Column | Purpose |

## Where it lives
3–6 main entry points (schema, shared validation, API router, main screen folders, e2e).

## Decisions
One line each: the WHY behind non-obvious technical choices.
```

## Context hygiene

Anything decided only in chat is lost on a clear — write it into `work/plan.md` (or `tech.md` / `README.md` if shipped) in the same reply. When resuming, read **only** the active phase's `tech.md` (if it exists), `work/plan.md`, and the feature's `README.md` — never unrelated phases.
