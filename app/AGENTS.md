# Sink Mobile App Development Guide

Expo SDK 58 React Native client (`@sink/app`) for [Sink](https://sink.cool) / Slite, built for iOS and Android using the [Bklit UI](https://bklit.com/docs/react-native) design system and Skia-based native charts.

## Stack & Commands

- **Package manager & tooling**: `pnpm` 12 with an isolated `app/pnpm-workspace.yaml` (`nodeLinker: hoisted` for Metro/autolinking compatibility; excluded from the root workspace). Unlike the root repo, `app/` intentionally uses standalone `oxlint`, `vitest`, and `typescript` 7 (excluded from `expo install` in `package.json`) rather than Vite+ (`vp`).
- Run all commands from `app/`.
- **Add Expo / native modules**: always run `npx expo install <pkg>` inside `app/` so versions match Expo SDK 58.
- **Update Bklit native charts**: `npx shadcn@latest add @bklit/native-charts`
- **Typecheck**: `pnpm check-types`
- **Lint**: `pnpm lint`
- **Tests**: `pnpm test` (single file: `pnpm test src/__tests__/formatters.test.ts`; do **not** pass `--` before the path or Vitest runs all files)
- **Native dev build** (required to test iOS Share Extension / Android Share Intent):
  - `pnpm prebuild` (or `pnpm prebuild:clean`)
  - `pnpm ios` / `pnpm android`

## Architecture

- `src/app/`: Expo Router routes only (`(auth)`, `(tabs)`, modals, `+native-intent.ts`). Keep business logic and UI primitives outside `src/app/`.
- `src/components/charts/`: Vendored Bklit UI native charts (Skia + Reanimated + Gesture Handler), excluded from Oxlint—do not hand-edit.
- `src/components/ui/`: Bklit-styled cross-platform UI primitives.
- `src/lib/api/`: Pure TypeScript Sink REST client (`SinkAPI`) with GET coalescing, single 429 `Retry-After` retry, explicit error types, and payload assembly.
- `src/lib/theme/`: Bklit light/dark surface tokens and 6 official chart palettes (`Primary`, `Ocean`, `Sunset`, `Grove`, `Vivid`, `Monochrome`).
- `src/lib/session/`: `expo-secure-store` credential persistence and auth failure escalation.
- Signing & identifiers: configure local overrides (`APPLE_TEAM_ID`, bundle IDs, Android package) in gitignored `app/.env.local` (see `app/README.md`); never hardcode personal Team IDs in `app.config.ts`.
- `/ios` and `/android` are generated via Expo CNG (`expo prebuild`) and gitignored. Never hand-edit them; configure native behavior in `app.config.ts` and `plugins/`.
