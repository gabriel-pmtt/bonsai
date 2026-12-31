## `frontendLayerRules()` — 3-layer frontend boundaries

**Scope:** `src/screens/**`, `src/app/**`, `src/features/**`, `src/components/**`, `src/lib/**`, `src/providers/**`, `src/client/**` · **Docs:** [typescript/react/architecture.md](../react/architecture.md)

| Kind | Rule |
| --- | --- |
| Syntax | Keep `_private/` only at the feature root (`features/<domain>/_private/`) or `components/` root — never inside a component folder. Place a component's exclusive files directly inside its `PascalCase/` folder next to its `index.ts`. |
| Import | No `@/features/*/*`, `**/features/*/*` — Import features only through their root `index.ts` front door (e.g. `@/features/orders`), never internal files. |
| Import | No `@/features`, `@/features/**`, `**/features`, `**/features/**` — Features are 100% isolated — never import another feature (or your own barrel `index.ts`). Compose multiple features in `screens/` or `app/`. |
| Import | No `@/screens`, `@/screens/**`, `**/screens`, `**/screens/**`, `@/app`, `@/app/**`, `**/app`, `**/app/**` — Features must not import `screens/` or `app/`. |
| Import | No `/^\.\.?/(?:.*/)?[A-Z][^/]*/.+/` — Import a `PascalCase/` component folder through its `index.ts` front door (e.g. `../OrderList`), never deep-import its internals. Promote shared internals to `_private/` instead. |
| Import | No `./_private`, `./_private/**` — A feature's `index.ts` is its public front door — never re-export from `./_private/**`. Promote the piece to the feature root instead. |
| Import | No `@/features`, `@/features/**`, `**/features`, `**/features/**`, `@/screens`, `@/screens/**`, `**/screens`, `**/screens/**`, `@/app`, `@/app/**`, `**/app`, `**/app/**` — Shared base (`components/`, `lib/`, `providers/`, `client/`) is domain-free — never import `features/`, `screens/`, or `app/`. |

## `reactRules()` — Shared React (web & mobile)

**Scope:** All React code (`apps/web`, `apps/mobile`) · **Docs:** [typescript/react/conventions.md](../react/conventions.md)

| Kind | Rule |
| --- | --- |
| Syntax | No `dark:` classes: semantic theme tokens already switch with the active theme. |
| Syntax | No blanket `form.watch()`: use `useWatch({ control, name })` in the subcomponent that reads that field. |
| Syntax | Pull `ref` out in the component signature (`{ ref, ...props }`) so the React Compiler doesn't treat every `props.*` read as a ref read. |
| Syntax | Use a single `classNames` record instead of separate `*ClassName` slot props. |

## `reactRules().features` — Feature folders

**Scope:** `src/features/**` (web & mobile) · **Docs:** [typescript/react/architecture.md](../react/architecture.md)

| Kind | Rule |
| --- | --- |
| Syntax | Don't export `*Page` or `*Screen` wrappers from `features/`; compose feature blocks directly in `screens/` (mobile) or `app/` (web). |
