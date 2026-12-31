# Mobile Architecture (`apps/mobile`, Expo Router)

Expo Router specifics on top of the 3-layer Bulletproof React architecture (`src/screens/` → `src/features/<domain>/` → `src/components/` & `src/lib/`) in [react/architecture.md](../react/architecture.md).

## Expo `src/app/` → `src/screens/` Split

Expo Router turns **every** file under `apps/mobile/src/app/` into a route (no ignore option). So navigation and screens are split:

```text
src/app/<path>.tsx          navigation only: one-line re-export
        │
        ▼
src/screens/<path>/         thin screen: index.tsx composing @/features/<domain> (auth-gate groups like `(app)`/`(onboarding)` stay in `src/app/` only)
```

```tsx
// ✅ src/app/auth/sign-in.tsx (screen options like <Stack.Screen /> live inside src/screens/auth/sign-in/index.tsx)
export { SignInScreen as default } from "@/screens/auth/sign-in";
```

- **Sections with sub-pages** are folders with `_layout.tsx` Stack (or inside `(tabs)/` when a tab owns sub-pages).
- **Declarative navigation:** use `<Link href …>` (or `<Link href asChild>` around a pressable card) for plain navigation instead of calling `router.push` inside `onPress` (reserve imperative `router.push` for navigation after a mutation or closing a sheet).

