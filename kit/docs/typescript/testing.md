# Testing

When to write which test, how E2E suites are structured, and what to do when a change breaks one.

## Which test

| What | Test | Where |
| --- | --- | --- |
| Pure calculation / parsing logic | Vitest unit tests, edge cases | `*.test.ts` beside the file |
| Critical user paths through the app | E2E flow, main happy/failure path | the app's `e2e/` folder, `pnpm e2e` |
| How a screen looks | no test: visual check / screenshot | the emulator or browser |

**What gets an e2e flow:** if this breaks unnoticed, does the user lose data, get stuck, or read a wrong number? Yes → a flow, written in the same step as the feature. No (copy, layout, empty states, placeholders, toasts, animations) → no flow.

**Grouping tested modules:** when a multi-file folder has modules with paired unit tests, group each pair in its own subfolder (`<name>/<name>.ts` + `<name>/<name>.test.ts`) so the parent folder stays uncluttered.

## E2E structure

Follow the same **root = public/entry, `_private/` = internal** rule used by the frontend and backend architectures. Organize E2E suites by feature, with suite entry points at the `e2e/` root and cross-feature internals in `e2e/_private/`:

```text
e2e/
├── <runner / global-setup & teardown>  # suite entry points (e.g. run.mts, global-setup.ts)
├── _private/                           # cross-feature helpers, subflows, saved auth state (internal to e2e/)
└── <feature>/
    ├── <flow>.spec.ts / <flow>.yaml    # runnable tests ONLY
    └── _private/                       # everything internal to this feature's tests (flat until large)
        ├── test-config.ts              # predetermined fixtures, scripts, flow variables
        ├── selectors.ts                # UI labels, placeholders, URL patterns (TS)
        ├── seed.ts                     # creates and cleans up this feature's fixture rows
        └── <actions>.ts / <subflow>.yaml  # reusable multi-step flow helpers / subflows
```

- **Feature root = runnable tests only** (`*.spec.ts` / `*.yaml`). Production code must **never** import from `e2e/` — tests depend on production, never the reverse.
- **`<feature>/_private/` holds all feature internals:** fixtures/config, selectors, seed, and reusable flow helpers/subflows stay flat inside `e2e/<feature>/_private/` — no extra `config/` or `_helpers/` split unless a feature grows large enough to warrant subfolders.
- **`e2e/_private/` holds cross-feature helpers:** anything reused by 2+ features inside the E2E suite (shared subflows, auth state helpers, hydration/wait utilities), never imported by production code.

### Reusable flow helpers

Never repeat raw multi-step interactions (walking a multi-step form, opening an entity, dismissing modals/sheets, asserting a complex summary) across tests. Extract them into reusable helper functions (TypeScript) or subflows (Maestro):

- **Callers pass data and intent; helpers own the mechanics.** Selectors, clicks/taps, waits, and intermediate assertions live inside the helper so the test body reads as the user flow it verifies.

```ts
// Good — test passes data, helper owns steps and selectors
await openOrder(page, FIXTURE.orderSlug);
await completeCheckoutSteps(page, CHECKOUT_PAYLOAD);
await expectOrderConfirmed(page, CHECKOUT_EXPECTATION);

// Bad — repeating raw multi-step interactions and selectors in every test
await page.getByPlaceholder("Street…").fill("123 Main St");
await page.getByRole("button", { name: "Next" }).click();
// …repeated across every spec that reaches confirmation
```

- **Place helpers by scope:** single-test helpers live at the bottom of that spec file; helpers shared across a feature live in `e2e/<feature>/_private/`; helpers shared across features live in `e2e/_private/`.

### Selectors and test IDs

- **Priority (web / Playwright):** accessible roles and labels first (`getByRole`, `getByLabel`), then visible text/placeholders; use `data-testid` only for dynamic list items or elements without a stable semantic role (charts, layout containers). CSS/structural selectors only as a last resort.
- **Priority (mobile / Maestro):** accessible labels when clear, or explicit `testID` props where native accessibility trees are ambiguous.
- **Parameterize dynamic IDs** as functions or templates (e.g. ``row: (id: string) => `order-row-${id}` ``).
- **Keep test dependencies one-way:** if you share `testID` constants across production and Playwright, define them in production/shared code and import them from `e2e/` — never import `e2e/` files from production code. Centralize UI copy/URL patterns in `e2e/<feature>/_private/selectors.ts`.

### Start signed in, unless auth is the subject

Don't replay the sign-in UI at the top of every test — it slows the suite down and makes unrelated failures look like auth failures. Reuse a saved session (e.g. Playwright `storageState` from global setup) or a dev-only fast sign-in entry point (e.g. a mobile `__e2e__` deep link). Only auth and onboarding tests walk the real sign-in/sign-up screens.

## E2E fixtures write their own data

- **Predetermined fixtures in `_private/test-config.ts`.** Define each feature's predetermined records, inputs, and expected outcomes in one typed config (using your schema/insert types where applicable) shared by both tests and `_private/seed.ts`.
- **Own rows only.** Each feature has its own users and fixtures, and each test/flow its own entities and records, so no seeded catalog or real row is read or changed and flows share a run without seeing each other's changes. Every fixture row carries `e2e` in a unique column or prefix; the seed deletes leftovers before inserting, and teardown deletes everything after (honouring `E2E_KEEP_DATA=true` to inspect DB state).
- **A local database only.** The runner/seed guards the DB host and refuses any other target.
- **Users sign up through the real auth endpoint**, never with a hand-made password row. Users that never sign in can be inserted directly.
- **Dates come from today** (via a local-today helper), and the flows check states and UI labels ("In progress", "Completed"), not hardcoded calendar dates or brittle day counts. Exact numbers belong in the unit test.
- **Each flow gets a fresh fixture**, so no flow depends on another and each runs alone.

## When code changes

Code a test covers (a `*.test.ts` beside it, or a feature with e2e flows) → run those tests before calling the change done. For standalone changes to a covered critical path, run **only the flows/specs that go through the changed code** (`pnpm e2e <flow> …`), never the whole suite. During multi-step feature builds, batch full feature/phase `pnpm e2e` runs at phase end or every ~3 steps on large builds. A change with no flow through it runs none.

| The test fails because… | Do |
| --- | --- |
| the change was meant to change that behavior | **ask the user before updating the test**, saying what it expected and what it will expect. Never edit a test just to make it pass |
| the change wasn't meant to | it caught a bug: fix the code, leave the test |
| a `testID` or copy the flow selects changed, behavior the same | update the flow, and say so in the report |
