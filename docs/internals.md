# How Bonsai maintains itself

[← README](../README.md)

How this repo builds, checks and releases Bonsai. To use Bonsai in a project, read the [usage guide](usage.md). To find your way around the folders, see the [map in the README](../README.md#where-things-live).

```text
write docs, skills and packages ──▶ build ──▶ check ──▶ publish
```

## Build

`pnpm build` runs in two steps, because the CLI ships what the first step produces:

1. **Packages.** Each library is compiled. The ESLint package also [generates its own docs](../scripts/generate-eslint-docs.mts) from the real rules, so the rule list can't fall behind the code.
2. **CLI.** The CLI is compiled, then a [staging script](../scripts/stage-cli-assets.mts) puts everything it needs to work offline inside its package:
   - a copy of the docs and skills;
   - the README, with links that also work on npm;
   - a map from each installed package to the docs it needs;
   - a schema, so editors can autocomplete the config file.

The map combines what each Bonsai package declares about itself with a [list of third-party frameworks](../scripts/frameworks.json). To support a new framework, add it to that list.

> The copies inside the CLI are replaced on every build. Always edit the originals.

## Checks

[CI](../.github/workflows/ci.yml) runs the build, types, lint and tests on every pull request and every push to `main`. To run them locally, build first, because some tests read the compiled packages:

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

Besides testing the code, the suite protects the docs:

- **[Links](../tests/docs-links.test.ts):** every relative link and optional section points to something that exists.
- **[Contracts](../tests/repo-contracts.test.ts):** packages, imports and commands shown in the docs are real, and no package or skill is missing from its list.

Lint uses [Bonsai's own ESLint package](../eslint.config.mjs), so a bad rule bothers us before it bothers anyone else.

## Keeping it generic

The kit can't mention the private projects it came from. Run `pnpm hooks:install` once per clone, and [Git hooks](../.githooks) will block commits that contain a forbidden word.

The words live in a local file that is never committed. Without that file, the hooks only show a warning. The [denylist script](../scripts/denylist/check-denylist.mts) defines where the file can be and what it looks like.

## Releasing

Each package has its own version. See [Publishing](publishing.md).
