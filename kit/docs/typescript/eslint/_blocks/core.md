## `coreRules()` — TypeScript & conventions

**Scope:** All packages and apps · **Docs:** [core/conventions.md](../../core/conventions.md) · [typescript/conventions.md](../conventions.md)

| Kind | Rule |
| --- | --- |
| Syntax | A variable holding a Zod schema is PascalCase and ends with `Schema` (OrderSchema). |
| Syntax | Put exports at the top of the file and private helper functions below. |

## `perfectionistConfig()` — Sorting (opt-in)

**Scope:** All packages and apps (opt-in) · **Docs:** [typescript/conventions.md](../conventions.md)

| Kind | Rule |
| --- | --- |
| Preset | `perfectionist.configs["recommended-line-length"]` (all rules downgraded to `"warn"`) |
| Rule | `perfectionist/sort-variable-declarations`: `"off"` |
| Rule | `perfectionist/sort-modules`: `"off"` |
| Rule | `perfectionist/sort-objects`: `["warn",{"order":"asc","type":"line-length"}]` |

## `complexityConfig()` — File, function & directory size, nesting depth & complexity

**Scope:** All packages and apps (`**/*.ts`, `**/*.tsx`) · **Docs:** [core/conventions.md](../../core/conventions.md) · [typescript/conventions.md](../conventions.md)

| Kind | Rule |
| --- | --- |
| Rule (`.ts`, `.tsx`) | `max-depth`: `["error",4]` — caps nested control-flow blocks to keep logic flat via early returns and helper extraction. |
| Rule (`.ts`, `.tsx`) | `bonsai/max-directory-files`: `["error",{"max":7}]` — caps direct source files per directory (excluding `index.*`, `*.test.*`, `*.spec.*`, `*.stories.*`, `*.d.ts`), reported once on the directory's anchor file to trigger grouping cohesive families into `kebab-case/` subfolders. Configure or exempt folders via `directoryFiles: { max, ignores, severity }` without disabling `max-lines` there (or `directoryFiles: false` to disable). |
| Rule (`.ts`) | `complexity`: `["error",18]` — caps cyclomatic complexity in logic, API modules, domains, use-cases, hooks, and helpers. |
| Rule (`.ts`) | `max-lines`: `["error",{"max":220,"skipComments":true,"skipBlankLines":true}]` — caps non-blank, non-comment lines per file to trigger promoting large modules into a colocated folder with an `index.ts` front door. |
| Rule (`.ts`) | `max-lines-per-function`: `["error",{"IIFEs":true,"skipComments":true,"max":112,"skipBlankLines":true}]` — caps non-blank, non-comment lines per function (including IIFEs) to encourage top-down orchestration. |
| Rule (`.tsx`) | `complexity`: `["error",20]` — caps cyclomatic complexity in React components, screens, and features. |
| Rule (`.tsx`) | `max-lines`: `["error",{"max":220,"skipComments":true,"skipBlankLines":true}]` — caps non-blank, non-comment lines per file to trigger promoting large components into a colocated `PascalCase/` folder with an `index.ts` front door. |
| Rule (`.tsx`) | `max-lines-per-function`: `["error",{"IIFEs":true,"skipComments":true,"skipBlankLines":true,"max":92}]` — caps non-blank, non-comment lines per component/function (including IIFEs) to encourage extracting sibling regions, stateful wrappers, and async bodies. |

Spread `...complexityConfig()` directly into any `eslint.config.js` alongside `composeRules(...)`, `...frontend.configs(...)`, or `...server.configs(...)` (it sets distinct built-in and `bonsai` plugin rules, so it never clobbers restricted-import or restricted-syntax blocks). Pass options such as `complexityConfig({ ignores: ["**/*.test.ts", "**/schema/**"], directoryFiles: { max: 8, ignores: ["src/components/*"] } })` to override globs, ignores, or thresholds:

```js
import { complexityConfig, composeRules, coreRules } from "@bonsai-dev/eslint";

export default [
  // ...parser and layer configs
  ...complexityConfig(),
];
```
