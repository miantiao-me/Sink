# Sink Mobile App Development Guide

Expo SDK 58 React Native client (`@sink/app`) for [Sink](https://sink.cool) / Slite, built for iOS and Android using the [Bklit UI](https://bklit.com/docs/react-native) design system and Skia-based native charts.

## Stack & Commands

- **Package manager**: `pnpm` 12 with an isolated `app/pnpm-workspace.yaml` (`nodeLinker: hoisted` for Metro/autolinking compatibility; intentionally excluded from the root Sink workspace).
- **Add Expo / native modules**: always run `npx expo install <pkg>` inside `app/` so versions match Expo SDK 58.
- **Update Bklit native charts**: `npx shadcn@latest add @bklit/native-charts`
- **Typecheck**: `pnpm check-types`
- **Lint**: `pnpm lint`
- **Tests**: `pnpm test`
- **Native dev build** (required to test iOS Share Extension / Android Share Intent):
  - `pnpm prebuild`
  - `pnpm ios` / `pnpm android`

## Architecture

- `src/app/`: Expo Router routes only (`(auth)`, `(tabs)`, modals, `+native-intent.ts`). Keep business logic and UI primitives outside `src/app/`.
- `src/components/charts/`: Vendored Bklit UI native charts (Skia + Reanimated + Gesture Handler), excluded from Oxlint.
- `src/components/ui/`: Bklit-styled cross-platform UI primitives (`BklitCard`, `SlidingSegmentedControl`, `Button`, `FieldRow`, `ToggleRow`, `Toast`, `Favicon`).
- `src/lib/api/`: Pure TypeScript Sink REST client (`SinkAPI`), GET coalescing, 429 `Retry-After` single retry, explicit error types, and payload assembly.
- `src/lib/theme/`: Bklit light/dark surface tokens and 6 official chart palettes (`Primary`, `Ocean`, `Sunset`, `Grove`, `Vivid`, `Monochrome`).
- `src/lib/session/`: `expo-secure-store` credential persistence and auth failure escalation.
- `/ios` and `/android` are generated via Expo CNG (`expo prebuild`) and gitignored. Never hand-edit them; configure native behavior in `app.config.ts` and `plugins/`.
