# Sink Mobile App

Cross-platform mobile client (iOS & Android) for self-hosted [Sink](https://sink.cool) and [Slite](https://github.com/miantiao-me/Slite) short-link instances, built with **Expo SDK 58** and the **[Bklit UI](https://bklit.com/docs/react-native)** design system & Skia native charts.

## What You Can Do

- **Shorten anywhere**: Paste a URL from the clipboard banner, create links with custom, random, or AI-suggested slugs, or share web pages directly into Sink from the iOS Share Sheet and Android Share Menu.
- **Manage every link option**: Filter by Active / Expired / All, search slugs, URLs, comments, and tags, copy short links in one tap, generate & share QR codes, and edit expiration, password protection, cloaking, OpenGraph metadata, and iOS/Android/geo redirects.
- **Explore live analytics**: Inspect rolling KPI totals, scrub visit & visitor curves with haptic feedback, use two fingers to measure percent changes across any time range, explore 7×24 activity heatmaps, and cross-filter by country, browser, OS, referrer, or device (in List, Bar, or Ring views).
- **Manage multiple instances**: Pair devices via QR code, store credentials securely on-device, and switch between multiple Sink or Slite deployments.
- **Customize Bklit themes**: Switch between System, Light, and OLED Dark modes plus all six official Bklit chart palettes (`Primary`, `Ocean`, `Sunset`, `Grove`, `Vivid`, `Monochrome`).

## Local Development

The mobile app uses an isolated `pnpm-workspace.yaml` so web and Cloudflare deployments do not install React Native dependencies. Run all commands inside `app/`:

```bash
cd app
pnpm install
```

### Run on iOS / Android (Development Build)

System Share Extension (iOS) and Share Intent (Android) require native projects generated via Expo Prebuild:

```bash
pnpm prebuild
pnpm ios      # or: pnpm android
```

### Custom Signing & Identifiers

`app.config.ts` does not hardcode an Apple Developer Team ID. Expo CLI automatically loads `app/.env.local` (gitignored) before running `prebuild` / `ios` / `android`, and shell or CI environment variables always take precedence over `.env.local`.

For local development, copy `.env.example` to `.env.local` and set the values you need:

```bash
cp .env.example .env.local
```

| Variable                                | Default                                 | Purpose                                 |
| --------------------------------------- | --------------------------------------- | --------------------------------------- |
| `APPLE_TEAM_ID`                         | _(unset)_                               | Apple Developer Team ID for Xcode       |
| `IOS_BUNDLE_IDENTIFIER`                 | `cool.sink`                             | iOS main app bundle identifier          |
| `IOS_SHARE_EXTENSION_BUNDLE_IDENTIFIER` | `${IOS_BUNDLE_IDENTIFIER}.share`        | iOS Share Extension bundle identifier   |
| `IOS_APP_GROUP_IDENTIFIER`              | `group.${IOS_BUNDLE_IDENTIFIER}`        | Shared App Group for Share Extension    |
| `ANDROID_PACKAGE`                       | `cool.sink`                             | Android application ID                  |

Then regenerate native projects and build:

```bash
pnpm prebuild --clean
pnpm ios      # or: pnpm android
```

In CI (e.g. GitHub Actions or EAS Build), pass the same variables as CI environment variables or secrets without creating `.env.local`.

### Checks & Tests

```bash
pnpm check-types
pnpm lint
pnpm test
```

## License

[AGPL-3.0-only](../LICENSE) © [miantiao-me](https://github.com/miantiao-me)
