# CI/CD (GitHub Actions)

Opt-in two-workflow pattern for TypeScript web + Expo mobile monorepos on GitHub Actions: fast, deterministic checks on every pull request, and heavier E2E suites gated to production-branch PRs, an explicit `e2e` label, or manual dispatch. Both workflows default to standard GitHub-hosted `runs-on: ubuntu-latest` (free tier, KVM supported for x86_64 Android emulators) so they work out of the box on personal accounts and GitHub Organizations alike. For what tests to write and when to run them locally, see [testing.md](../testing.md).

## 1. Fast PR checks (`.github/workflows/ci.yml`)

Runs on every `pull_request` to catch sync drift, broken links, type/lint regressions, unit test failures, and broken web builds before merge:

- **Workflow hygiene:** set `permissions: { contents: read }`, `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`, an explicit `timeout-minutes` (e.g. `15`), and `pnpm` caching via `actions/setup-node` (`cache: pnpm`) with `pnpm install --frozen-lockfile`.
- **Checks to run:** `pnpm bonsai check`, `pnpm bonsai check-links`, `pnpm typecheck`, `pnpm lint`, unit `pnpm test`, and the web production build.
- **Dummy env vars for SSR/prerender builds:** when the web build loads server modules at build time, pass dummy test-only env vars (such as `BETTER_AUTH_SECRET`, `DATABASE_URL`, etc.) directly on the build step — never pull real production secrets into PR CI.

```yaml
name: CI
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  checks:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm bonsai check
      - run: pnpm bonsai check-links
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm test
      - run: pnpm --filter @app/web build
        env:
          BETTER_AUTH_SECRET: ci-build-dummy-secret-not-for-production
```

## 2. E2E workflow (`.github/workflows/e2e.yml`)

Runs heavier full-stack web/mobile E2E suites only when needed — on PRs targeting the production branch (`main`/`master`), PRs labeled `e2e`, or manual `workflow_dispatch`:

- **Explicit `if:` guard on `labeled`:** GitHub Actions fires `pull_request` (`types: [labeled]`) for *any* label added to a PR. Guard the job so unrelated labels never trigger E2E:

```yaml
on:
  pull_request:
    types: [opened, synchronize, reopened, labeled]
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: e2e-${{ github.ref }}
  cancel-in-progress: true
jobs:
  e2e:
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event_name == 'pull_request' && github.event.action == 'labeled' && github.event.label.name == 'e2e') ||
      (github.event_name == 'pull_request' && github.event.action != 'labeled' && (github.base_ref == 'main' || contains(github.event.pull_request.labels.*.name, 'e2e')))
    runs-on: ubuntu-latest
    timeout-minutes: 40
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: app
          POSTGRES_PASSWORD: app
          POSTGRES_DB: app_e2e
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 5s
          --health-retries 10
```

- **Zero real secrets:** run against the disposable Postgres `services:` container and test-only env vars only.
- **Upload failure artifacts:** add an `actions/upload-artifact` step with `if: failure()` to capture Maestro screenshots (`~/.maestro/tests/**`) and API/Metro logs so failures can be diagnosed without re-running locally.

<!-- @include ./_blocks/ci-expo.md when docs/typescript/expo -->

## Optional: Blacksmith runners

GitHub Organizations wanting faster builds and E2E runs can swap `runs-on: ubuntu-latest` for a Blacksmith x64 Linux runner such as `blacksmith-4vcpu-ubuntu-2404` as a drop-in replacement:

- **x64 KVM support:** Blacksmith x64 Linux runners support KVM (required for hardware-accelerated x86_64 Android emulators) and include a generous free tier for GitHub Organizations.
- **Avoid ARM64 for Android E2E:** ARM64 Linux runners do not support KVM, making x86_64 Android emulators unusable or prohibitively slow.
- **New GitHub Organizations:** newly created orgs may require a quick one-time verification with Blacksmith before runners activate.
