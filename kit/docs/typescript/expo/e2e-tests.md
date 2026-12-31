# Mobile E2E (`apps/mobile/e2e`, Maestro)

End-to-end tests that drive the real app on the Android emulator: they tap, type, and check what the screen shows against the real API and database. When to write one, folder structure (`e2e/<feature>/` + `_private/`), reusable helpers, fixture rules, and what to do when one breaks: [typescript/testing.md](../testing.md). This doc covers the mobile/Maestro setup.

## Flow example

[Maestro](https://docs.maestro.dev) plays a YAML flow top to bottom, failing on the first unmet command or assertion (`${NAME}` variables come from `-e`, plus `${MAESTRO_FILENAME}`):

```yaml
appId: com.app.mobile
name: Cancelling an order returns it to draft
---
- runFlow: _private/open-order.yaml
- assertVisible:
    id: order-row-1
    text: ".*Open order.*"
- tapOn:
    id: order-actions
- extendedWaitUntil:
    visible:
      id: order-confirm-cancel
    timeout: 15000
```

## Running

Use the project's E2E build and run scripts (configured in `AGENTS.md`, typically `pnpm e2e:build` once and after native/config changes, `pnpm dev` for API + Metro, and `pnpm e2e [path/to/flow.yaml]`).

The result prints per flow (`[Passed]` / `[Failed]`). A failure names the step and points at `~/.maestro/tests/<date>/`, which holds a screenshot of the moment it failed. `E2E_KEEP_DATA=true` keeps test rows in the local database for inspection.

## What happens in a run

**Once: the test app.** The project's E2E build script runs `expo prebuild` into `apps/mobile/android/` (generated, git-ignored), compiles a **debug** build of the app (`appId` from `app.json`), and installs it on the emulator. A debug build loads its JavaScript from the running Metro, so JS-only changes need no native rebuild.

**Each E2E run (`apps/mobile/e2e/run.mts`):**
- Verifies the app, API, and Metro ports (from `.env` / checkout config) and acquires a shared emulator lock so concurrent worktrees take turns.
- Points the app at this checkout's Metro (`adb run-as`), forwards the API port (`adb reverse`), and enables Reduce Motion so endless animations don't stall Maestro.
- Seeds per-flow fixtures (`<feature>/_private/seed.ts`), runs `maestro test` with the feature's flow env vars, then releases the lock and cleans up test rows.

**Each flow** starts with a login/navigation subflow (e.g. `<feature>/_private/open-<entity>.yaml`), which opens `<scheme>://__e2e__?email=…&password=…&next=<screen>`. That link lands on the dev-only `apps/mobile/src/screens/__e2e__/index.tsx`: it closes open screens/sheets, clears cached data, signs in like the sign-in form, and opens `next`. It is the only test code inside the app, and works only in development (`__DEV__`) with `EXPO_PUBLIC_E2E=1` in `apps/mobile/.env`; anywhere else it redirects home, and production builds omit it.

## Mobile-specific files

Feature folders under `apps/mobile/e2e/` follow the `<feature>/` + `_private/` layout in [typescript/testing.md](../testing.md). Mobile adds two runner/app entrypoints (plus the project's native debug-build script):

```text
apps/mobile/src/screens/__e2e__/index.tsx  dev-only fast sign-in screen (route: src/app/__e2e__.tsx)
apps/mobile/e2e/run.mts                    locks emulator, wires adb, seeds, runs Maestro, cleans up
```

## Maestro & Android specifics

- **Wiring a new feature into `run.mts`:** after creating the feature folder (`_private/test-config.ts`, `_private/seed.ts`, and flows), call its seed/cleanup and spread its flow env vars in `apps/mobile/e2e/run.mts`.
- **Per-flow data copy (`${MAESTRO_FILENAME}`):** each flow reaches its own fixture copy by appending `_${MAESTRO_FILENAME}` to a fixture id (`${ITEM}_${MAESTRO_FILENAME}`). Keep flow filenames short (a `publicId` holds 21 characters) and unique across features.
- **Parameterized subflows:** pass per-call values to reusable YAML subflows via `runFlow` with `env:`.
- **Android `testID`:** place `testID` on the visible element — Android skips transparent wrapper views.
- **Sheets:** a sheet is its own window, so opening the screen again leaves it on top, and Android's back steps to the sheet's previous face instead of closing it. Close one with a shared close-sheet subflow (e.g. tapping the dimmed backdrop).
- **Emulator lock:** an agent whose run prints "waiting for it to end" tells the user in one line that another e2e is running and lets it wait — never start a parallel run or delete the lock.

## Linux emulator & CI gotchas

Generic optimizations when running the Android emulator + Maestro suite on headless Linux or CI (runner-agnostic):

- **Single-ABI debug APK (`-PreactNativeArchitectures=x86_64`):** pass `-PreactNativeArchitectures=x86_64` to Gradle when building the debug APK for Linux x86_64 emulators — avoids compiling native C++ for all 4 ABIs (~4x faster).
- **Three separate caches (`actions/cache/restore` + immediate `actions/cache/save`):**
  1. **Debug APK:** key on native inputs (`apps/mobile/app.json`, `apps/mobile/package.json`, `patches/**`) — **not** the full monorepo lockfile, so unrelated web/API dependency updates don't bust native builds.
  2. **AVD snapshot:** `~/.android/avd/*` and `~/.android/adb*`.
  3. **Maestro CLI:** `~/.maestro`.
  - Use `actions/cache/restore` followed by an immediate `actions/cache/save` right after each build/install step (instead of post-job `actions/cache`) so expensive artifacts are preserved even if a later test fails. Running the E2E workflow once on the base branch via `workflow_dispatch` warms all three caches for subsequent PRs.
- **`reactivecircus/android-emulator-runner`:** invoke a dedicated `.sh` script (`script: bash ...`) rather than multiline inline bash functions — the action executes each line in its own `sh -c`. On `ubuntu-latest`, free runner disk space before installing Android system images on cold builds.
- **Pre-warm Metro's Android bundle:** before invoking Maestro, fetch Metro's manifest with `expo-platform: android`, read `launchAsset.url`, and request that bundle URL so the first flow does not time out waiting for cold bundling.

## Cross-platform & Windows pnpm monorepo gotchas

- **ESM resolution inside a CJS Expo app:** add `apps/mobile/e2e/package.json` with `{ "type": "module" }` so `tsx` resolves ESM-only workspace and kit packages when running E2E scripts inside a CommonJS Expo package.
- **Expo CLI on Windows:** use `pnpm exec expo` instead of `npx expo` in scripts so Windows resolves the workspace binary reliably.
- **Windows `MAX_PATH` (260 chars) in worktrees:** Gradle/CMake native builds can fail inside deeply named git worktrees — build the shared debug APK from the shorter main checkout path instead.
