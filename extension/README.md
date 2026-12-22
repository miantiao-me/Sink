# Sink Browser Extension

Shorten the current page, browse and search your links, and inspect click trends directly from Chrome, Edge, Arc, or Firefox using your self-hosted [Sink](https://sink.cool) instance.

## What you can do

- **One-click shortening (Popup):** Opens on the active tab, checks whether a short link already exists for the current URL, and lets you copy, view a QR code, generate a custom/random/AI slug, or set domain, tags, note, and expiration.
- **Link management & analytics (Side Panel):** Browse, filter (active/expired, tag, sort), search, copy, delete links, and inspect instance or per-link click counts and 24h / 7d / 30d trend charts without leaving your tab.
- **Instant background actions:** Right-click any page or link to shorten and copy it, or press `Alt+Shift+S` (quick shorten) and `Alt+Shift+L` (open side panel).
- **Multi-instance & minimal permissions:** Connect multiple self-hosted Sink instances with your `SINK_SITE_TOKEN`. Tokens stay in local browser storage, and host access is requested only for the instance origins you configure — no `<all_urls>` permission and no server-side `SINK_API_CORS` required.

## Development

From the repository root:

```bash
pnpm install
pnpm dev:extension                              # Chrome (MV3) with HMR
pnpm --filter @sink/extension dev:firefox       # Firefox (MV2)
pnpm build:extension                            # Production build (.output/chrome-mv3)
pnpm --filter @sink/extension build:firefox     # Production build (.output/firefox-mv2)
pnpm zip:extension                              # Package release zip
pnpm check:extension                            # Typecheck, Oxfmt, Oxlint
pnpm test:extension                             # Vitest unit tests
```

Load the unpacked extension from `extension/.output/chrome-mv3` in Chrome/Edge (`chrome://extensions` → **Load unpacked**), or load `extension/.output/firefox-mv2/manifest.json` via Firefox `about:debugging`.
