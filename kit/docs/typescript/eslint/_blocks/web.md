## `webRules()` — Web additions (on top of `reactRules`)

**Scope:** `apps/web/**` · **Docs:** [typescript/tanstack-start/architecture.md](../tanstack-start/architecture.md) · [typescript/react/conventions.md](../react/conventions.md)

| Kind | Rule |
| --- | --- |
| Import | No `tailwind-merge` — Import `twMerge` from `@/lib/tailwind`: the stock one drops custom sizes like `text-body`. |
| Import | No `tailwind-variants` *(type imports allowed)* — Import `tv` from `@/lib/tailwind`: it carries our twMergeConfig. |

**Wrapper exceptions:** `src/lib/tailwind.ts`

## `webRules().rawControls` — Opt-in raw HTML controls

**Scope:** Opt-in (`apps/web/src/features/**`) · **Docs:** [typescript/react/conventions.md](../react/conventions.md)

| Kind | Rule |
| --- | --- |
| Syntax | Use the kit primitives in `@/client/components/` (`TextInput`, …) instead of raw `<input>` or `<select>`. |
