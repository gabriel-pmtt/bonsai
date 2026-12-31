## `expoRules()` — Mobile additions (on top of `reactRules`)

**Scope:** `apps/mobile/**` · **Docs:** [typescript/expo/architecture.md](../expo/architecture.md)

| Kind | Rule |
| --- | --- |
| Syntax | Breaks on native: no `hover:`, `grid`, `space-*`, `divide-*`, and line heights are ratios (`leading-[1.4]`), never rem. |
| Import | No `expo-haptics` — Use `haptics` from `@/lib/haptics`. |
| Import | No `tailwind-merge` — Import `twMerge` from `@/lib/tailwind`: the stock one drops custom sizes like `text-body`. |
| Import | No `tailwind-variants` *(type imports allowed)* — Import `tv` from `@/lib/tailwind`: it carries our twMergeConfig. |
| Import | No `react-native` (`TextInput`) — Use the kit's inputs from `@/components/Inputs` (TextField, TextArea, NumberField…). |
| Import | No `@app/api` *(type imports allowed)* — Mobile imports only types from `@app/api`: a value import bundles server code into the app. |
| Import | No `react-native` (`useColorScheme`) — Read the theme from `useThemePreference().resolvedScheme`: it knows the in-app override. |

**Wrapper exceptions:** `src/lib/tailwind.ts`, `src/lib/haptics.ts`, `src/components/Inputs/**`, `src/providers/ThemePreference.tsx`
