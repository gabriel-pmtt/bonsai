# Verifying the Mobile App (`apps/mobile`)

How mobile verification works across physical devices, the Android emulator, and Maestro E2E — what runs where, when to use each tool, and how to run a fast emulator check when needed. Project-specific script names, AVD names, and SDK paths live in the repo's `AGENTS.md`.

## How the pieces fit together

| Tool | Runs on | App it opens | Used for | When |
| --- | --- | --- | --- | --- |
| **Physical device** | iOS / Android device | Expo Go or dev build (via Metro) | Day-to-day UI/UX, feel, animations, gestures, platform-specific details | Always (default loop) |
| **Emulator screenshot check** | Headless Android emulator | Expo Go or dev build (via Metro) | Checking native styling, Android layout, keyboard avoidance, dark mode | **Opt-in** — when asked or when a change has real Android/native risk |
| **E2E suite** (Maestro) | Same Android emulator | Compiled debug build | Scripted end-to-end regression tests against the real API + DB | Targeted flows on standalone covered changes; full feature/phase runs at phase end or every ~3 steps ([testing.md](../testing.md), [e2e-tests.md](./e2e-tests.md)) |

- **One shared emulator:** a single Android AVD can serve both ad-hoc checks and Maestro across parallel git worktrees (one checkout owns it at a time). Maestro **requires** a compiled debug build on the emulator rather than Expo Go.
- **One Metro per checkout:** each checkout runs its own Metro port (default `8081`, or a worktree-assigned `RCT_METRO_PORT` in `apps/mobile/.env`).
- **Expo web is never a mobile check:** on web, styling resolves to plain CSS, so native-runtime bugs (like `rem` line heights or gesture conflicts) don't reproduce there.

## Fast 1-command emulator check

Prefer a single repo screenshot script (when configured in `AGENTS.md`) over multi-step `adb` calls so the daemon stays alive in one shell invocation: boot the emulator if needed, open the dev-only `/__e2e__` route signed in as a seeded dev account (skipping animated sign-in screens), wait for Metro bundling, and capture light/dark PNGs.

## Manual `adb` reference

- **Reload after token/CSS changes:** restart Expo with `--clear`.
- **Inspect & act:** `adb exec-out screencap -p > shot.png` · `adb shell screenrecord` · `adb shell uiautomator dump` (uses `testID` on visible views) · `adb shell input tap X Y` / `swipe X1 Y1 X2 Y2 ms` / `text "..."` (`%s` = space).
- **Navigate:** `adb shell am start -a android.intent.action.VIEW -d "exp://10.0.2.2:<metro-port>/--/<route>"`.
- **Logs / reload:** JS logs print in the Expo terminal; native crashes in `adb logcat`. Force reload only if stale: `adb shell am force-stop host.exp.exponent` and reopen the deep link.
- **Endless animations** (e.g. an animated `/auth/sign-in` background) make `uiautomator dump` time out (`could not get idle state`); use `/__e2e__` to skip sign-in, or coordinates + screenshots on animated routes.
- **Fake GPS (location features):** `adb shell appops set com.android.shell android:mock_location allow`, then for `gps`, `fused`, `network`: `cmd location providers add-test-provider <p>`, `set-test-provider-enabled <p> true`, `set-test-provider-location <p> --location <lat>,<lng>`. Remove with `remove-test-provider <p>` afterwards.

## Checklist when running an emulator check

1. Capture light and dark mode.
2. On forms, confirm the keyboard doesn't cover the focused input or submit button.
3. Check large text if layout is dense: `adb shell settings put system font_scale 1.3` (reset to `1.0` after).
4. iOS-only details (SF font, safe-area/notch, sheet corners, shadows) still require checking on an iOS simulator or physical iPhone — note that explicitly instead of claiming iOS parity from Android.
