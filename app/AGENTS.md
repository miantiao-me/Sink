# Sink Mobile App Development Guide

Expo SDK 58 React Native client (`@sink/app`) for [Sink](https://sink.cool) / Slite, built for iOS and Android using the [Bklit UI](https://bklit.com/docs/react-native) design system and Skia-based native charts.

## Stack & Commands

- **Package manager & tooling**: `pnpm` 12 with an isolated `app/pnpm-workspace.yaml` (`nodeLinker: hoisted` for Metro/autolinking compatibility; excluded from the root workspace). Unlike the root repo, `app/` intentionally uses standalone `oxlint`, `vitest`, and `typescript` 7 (excluded from `expo install` in `package.json`) rather than Vite+ (`vp`).
- Run all commands from `app/`:

```bash
cd app
pnpm install
pnpm check-types
pnpm lint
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

| Variable | Default | Purpose |
| --- | --- | --- |
| `APPLE_TEAM_ID` | _(unset)_ | Apple Developer Team ID for Xcode |
| `IOS_BUNDLE_IDENTIFIER` | `cool.sink` | iOS main app bundle identifier |
| `IOS_SHARE_EXTENSION_BUNDLE_IDENTIFIER` | `${IOS_BUNDLE_IDENTIFIER}.share` | iOS Share Extension bundle identifier |
| `IOS_APP_GROUP_IDENTIFIER` | `group.${IOS_BUNDLE_IDENTIFIER}` | Shared App Group for Share Extension |
| `ANDROID_PACKAGE` | `cool.sink` | Android application ID |

After changing signing variables, run `pnpm prebuild:clean` before `pnpm ios` / `pnpm android`.

## Architecture

- `src/app/`: Expo Router routes only (`(auth)`, `(tabs)`, modals, `+native-intent.ts`). Keep business logic and UI primitives outside `src/app/`.
- `src/components/charts/`: Vendored Bklit UI native charts (Skia + Reanimated + Gesture Handler), excluded from Oxlint—do not hand-edit.
- `src/components/ui/`: Bklit-styled cross-platform UI primitives.
- `src/lib/api/`: Pure TypeScript Sink REST client (`SinkAPI`) with GET coalescing, single 429 `Retry-After` retry, explicit error types, and payload assembly.
- `src/lib/theme/`: Bklit light/dark surface tokens and 6 chart palettes (`Sink Default`, `Ocean`, `Sunset`, `Grove`, `Vivid`, `Monochrome`) synced with root `DESIGN.md` and `shared/config/chart-palettes.ts`.
- `src/lib/i18n/` & `src/locales/`: 12-locale i18n engine (`I18nProvider` persisted via `expo-secure-store` with system auto-detection + manual selector) and JSON dictionaries aligned with root `i18n/config.json`; verified by root `pnpm locales:check`.
- `src/lib/session/`: `expo-secure-store` credential persistence and auth failure escalation.
- `assets/images/`: Platform icons (`sink-icon.png`, `android-icon-{foreground,background,monochrome}.png`, `splash-icon.png`), regenerated via root `pnpm build:icons`.
- `/ios` and `/android` are generated via Expo CNG (`expo prebuild`) and gitignored. Never hand-edit them; configure native behavior in `app.config.ts` and `plugins/`.
