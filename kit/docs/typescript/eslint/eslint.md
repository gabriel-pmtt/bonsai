# ESLint Rules Catalog

> **Auto-generated** from `@bonsai-dev/eslint`. Do not edit by hand.

## Composing Flat Configs Safely

In ESLint flat config, a later block that sets `@typescript-eslint/no-restricted-imports` or `no-restricted-syntax` **silently replaces** those rules from earlier blocks for matching files. Never add a follow-up `composeRules(...)` block after `...frontend.configs(...)` or `...server.configs(...)` for overlapping files — pass shared and per-layer presets into `.configs({ shared, ... })` instead:

```js
// ❌ Overwrites layer boundaries (`frontend.features`, `frontend.featureIndex`, `drizzle`) on `src/features/**`
...frontend.configs([core, web, drizzle]),
{ files: ["src/features/**/*.{ts,tsx}"], rules: composeRules(core, web, web.features) },

// ✅ Preserves all 3-layer boundaries and merges per-layer presets safely
...frontend.configs({
  shared: [core, web, drizzle],
  features: [web.features, web.rawControls],
}),
```

The same `{ shared, entryLayer, useCases, domains, domainIndex, crossReads }` object form works on `serverRules().configs(...)`.

<!-- @include ./_blocks/core.md -->

<!-- @include ./_blocks/drizzle.md when docs/typescript/drizzle -->

<!-- @include ./_blocks/redis.md when docs/typescript/redis -->

<!-- @include ./_blocks/server.md when docs/typescript/node/architecture.md -->

<!-- @include ./_blocks/react.md when docs/typescript/react -->

<!-- @include ./_blocks/web.md when docs/typescript/tanstack-start -->

<!-- @include ./_blocks/expo.md when docs/typescript/expo -->
