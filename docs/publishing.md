# Publishing New Versions

[← README](../README.md)

This monorepo versions and publishes every `@bonsai-dev/*` package independently to npm using [Changesets](../.changeset/config.json) (`"access": "public"`, `"updateInternalDependencies": "patch"`).

## Release flow

Run from a clean, up-to-date `main` branch (`git checkout main && git pull`):

```bash
pnpm changeset          # select changed packages & bump type
pnpm version-packages   # bumps package.json versions & generates CHANGELOG.md files
git add -A
git commit -m "chore: release <version>"
pnpm release            # runs build + typecheck + lint + test + changeset publish (tags HEAD)
git push --follow-tags  # pushes release commit and release tags to origin
```

Defined in [package.json](../package.json), `pnpm release` runs the full verification pipeline (`pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test` — see [internals.md](internals.md)) followed by `changeset publish`, which publishes bumped/new packages to npm and creates `<pkg>@<version>` git tags on `HEAD`.

## Package selection & SemVer guide

| Changed area | Package to select |
| --- | --- |
| `kit/docs/`, `kit/agents/`, `kit/packages/cli/`, or `kit.docs.json` | `@bonsai-dev/cli` (bundles & syncs docs/skills) |
| `kit/packages/typescript/<pkg>/` | `@bonsai-dev/<pkg>` |

- **Bump types on `0.x`:**
  - `patch` (`0.1.x`) — fixes, docs, skills, and backwards-compatible additions (auto-updates under `^0.1.0`).
  - `minor` (`0.x.0`) — breaking changes while in `0.x`.
  - `major` (`1.0.0`) — stabilizing a public v1 API (standard SemVer applies from `1.0.0` onward).
- **Dependent & new packages:** workspace dependents are bumped automatically by Changesets (`updateInternalDependencies: "patch"`), and unpublished new packages are published at their initial `package.json` version by `changeset publish` (adding a changeset entry is optional for generating an initial `CHANGELOG.md`).
