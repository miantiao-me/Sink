# Sink Browser Extension

Shorten the current page, browse and search your links, and inspect click trends directly from Chrome, Edge, Arc, or Firefox using your self-hosted [Sink](https://sink.cool) instance.

## What You Can Do

- **One-click shortening (Popup):** Opens on the active tab, checks whether a short link already exists for the current URL, and lets you copy, view a QR code, generate a custom / random / AI slug, or set domain, tags, note, and expiration.
- **Link management & analytics (Side Panel):** Browse, filter (active/expired, tag, sort), search, copy, delete links, and inspect instance or per-link click counts and 24h / 7d / 30d trend charts without leaving your tab.
- **Instant background actions:** Right-click any page or link to shorten and copy it, or press `Alt+Shift+S` (quick shorten) and `Alt+Shift+L` (open side panel).
- **Multi-instance & minimal permissions:** Connect multiple self-hosted Sink instances with your `SINK_SITE_TOKEN`. Tokens stay in local browser storage, and host access is requested only for the instance origins you configure — no `<all_urls>` permission and no server-side `SINK_API_CORS` required.

## Credits

- [**Bklit**](https://bklit.com/) / [**Bklit UI**](https://github.com/bklit/bklit-ui) — Visual design system and chart language.

## License

[AGPL-3.0-only](../LICENSE) © [miantiao-me](https://github.com/miantiao-me)

---

<sub>Building or testing the extension locally? See [extension/AGENTS.md](./AGENTS.md).</sub>
