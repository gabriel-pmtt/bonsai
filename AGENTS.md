# AGENTS.md

## The repo

Bonsai (Bunch Of Norms, Shortcuts & AI): a 100% project-agnostic engineering kit under `kit/` (conventions in `kit/docs/`, AI skills & hooks in `kit/agents/`, stack-agnostic CLI in `kit/packages/cli/`, and independent opt-in libraries in `kit/packages/<stack>/*`). Repo-level guides live in `docs/`, repo-local skills in `.agents/`, automation blueprints in `automations/`, and internal build scripts/manifests in `scripts/`. See the [README](README.md#where-things-live) for the full layout and [docs/internals.md](docs/internals.md) for how the repo builds and checks itself.

## Rules & verification

- **Paired docs:** when changing a package's public API, exports, or behavior, read its `kit.docs.json` and review those docs in `kit/docs/` in the same turn (skip for internal refactors that don't change the contract). When changing `kit/packages/typescript/eslint/`, run `pnpm docs:eslint` to regenerate `kit/docs/typescript/eslint/`.
- **Idiomatic & industry-standard by default:** follow each ecosystem's established conventions (TypeScript/Node, `.NET`, etc.) instead of inventing bespoke abstractions, Hungarian notation, or style dogma. Keep shared libraries pure, configurable (prefer explicit config factories over implicit `process.env` reads), and free of UI/transport leakage. Only push back on a new proposal when it introduces a concrete anti-pattern (e.g. UI/transport leakage in core packages, unconfigurable `process.env` singletons, or subjective style rules as linter errors).
- **100% project-agnostic:** never reference a specific project or domain in `kit/` — use generic domains (`orders`, `items`, `projects`, `users`, `@app/...`).
- **Package internals live in `src/_private/`:** never create `_shared/` folders and never re-export from `src/_private/` in `src/index.ts`.
- **Keep docs short:** one rule, one place — link instead of repeating; document contracts, the WHY, and at most 1 concise `✅ / ❌` per non-obvious rule; mark ESLint-backed rules with `[ESLint]` (no AST details); place optional integration sections in `_blocks/` via `<!-- @include ./_blocks/<file>.md when <docs/path | pkg:name> -->`. Never edit staged copies under `kit/packages/cli/{docs,agents}/` directly.
- **No internal file paths in comments:** reference concepts or public contracts instead of internal file paths (paths drift silently when files move); in markdown docs, use a validated link or describe the behavior instead of writing plain-text paths, and never name internal functions (public exports and commands are fine).
- **Verification before finishing:** run `pnpm build` (builds workspace `dist/` and CLI assets), then `pnpm typecheck`, `pnpm lint`, and `pnpm test` (validates markdown links, `@include` directives, `kit.docs.json`, and `frameworks.json`).
- **pnpm only** — never `npm` or `yarn`.
