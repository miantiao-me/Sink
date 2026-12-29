# Sink Mobile App Development Guide

Expo SDK 58 React Native client (`@sink/app`) for [Sink](https://sink.cool) / Slite, built for iOS and Android using the [Bklit UI](https://bklit.com/docs/react-native) design system and Skia-based native charts.

## Stack & Commands

- **Package manager & tooling**: `pnpm` 12 with an isolated `app/pnpm-workspace.yaml` (`nodeLinker: hoisted` for Metro/autolinking compatibility; excluded from the root workspace). `app/` uses standalone `vitest` and `typescript` 7 (excluded from `expo install` in `package.json`), while formatting, linting, and type-aware checks are unified through the root Vite+ config (`vite.config.ts`, invoked via `vp -C .. check app` or root `pnpm check` / `pnpm check:app`).
- Run commands from `app/` (or run `pnpm check:app` from the repo root):

```bash
cd app
pnpm install
pnpm check                                # runs root `vp -C .. check app` (Oxfmt + Oxlint + typecheck)
pnpm check-types                          # standalone TS 7 `tsc --noEmit`
pnpm test                                 # single file: pnpm test src/__tests__/formatters.test.ts (no `--` before path)
```

- **Add Expo / native modules**: always run `npx expo install <pkg>` inside `app/` so versions match Expo SDK 58.
- **Update Bklit native charts**: `npx shadcn@latest add @bklit/native-charts`
- **Native dev build** (required to test iOS Share Extension / Android Share Intent):

```bash
pnpm prebuild          # or: pnpm prebuild:clean
pnpm ios               # or: pnpm android
```

## Signing & Identifiers

`app.config.ts` never hardcodes a personal Apple Developer Team ID. Expo CLI loads gitignored `app/.env.local` automatically before `prebuild` / `ios` / `android`; shell or CI env vars take precedence. Copy `.env.example` to `.env.local` for local overrides:

| Variable                                | Default                          | Purpose                               |
| --------------------------------------- | -------------------------------- | ------------------------------------- |
| `APPLE_TEAM_ID`                         | _(unset)_                        | Apple Developer Team ID for Xcode     |
| `IOS_BUNDLE_IDENTIFIER`                 | `cool.sink`                      | iOS main app bundle identifier        |
| `IOS_SHARE_EXTENSION_BUNDLE_IDENTIFIER` | `${IOS_BUNDLE_IDENTIFIER}.share` | iOS Share Extension bundle identifier |
| `IOS_APP_GROUP_IDENTIFIER`              | `group.${IOS_BUNDLE_IDENTIFIER}` | Shared App Group for Share Extension  |
| `ANDROID_PACKAGE`                       | `cool.sink`                      | Android application ID                |

After changing signing variables, run `pnpm prebuild:clean` before `pnpm ios` / `pnpm android`.

## iOS releases

Prefer the same version and build number for public TestFlight and the App Store. Distribute the release candidate to the external Beta Testers group before the App Store release, then select that tested build for the store. If the candidate changes, repeat the external test when possible. Verify both build numbers in App Store Connect and report any mismatch.

## Architecture

- `src/app/`: Expo Router routes only (`(auth)`, `(tabs)`, modals, `+native-intent.ts`). Keep business logic and UI primitives outside `src/app/`.
- `src/components/charts/`: Vendored Bklit UI native charts (Skia + Reanimated + Gesture Handler), excluded from root Oxlint and Oxfmt—do not hand-edit.
- `src/components/ui/`: Bklit-styled cross-platform UI primitives.
- `src/lib/api/`: Pure TypeScript Sink REST client (`SinkAPI`) with GET coalescing, single 429 `Retry-After` retry, explicit error types, and payload assembly.
- `src/lib/analytics/`: Analytics loaders, date ranges, dimension filters, and chart data transformations.
- `src/lib/theme/`: Bklit light/dark surface tokens and 6 chart palettes (`Primary`, `Ocean`, `Sunset`, `Grove`, `Vivid`, `Monochrome`) synced with root `DESIGN.md` and `shared/config/chart-palettes.ts`.
- `src/lib/i18n/` & `src/locales/`: 12-locale i18n engine (`I18nProvider` persisted via `expo-secure-store` with system auto-detection + manual selector) and JSON dictionaries aligned with root `i18n/config.json`; verified by root `pnpm locales:check`.
- `src/lib/session/`: `expo-secure-store` credential persistence and auth failure escalation.
- `assets/images/`: Platform icons (`sink-icon.png`, `android-icon-{foreground,background,monochrome}.png`, `splash-icon.png`), regenerated via root `pnpm build:icons`.
- `/ios` and `/android` are generated via Expo CNG (`expo prebuild`) and gitignored. Never hand-edit them; configure native behavior in `app.config.ts` and `plugins/`.
