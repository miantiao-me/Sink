# ⚡ Sink

**A Simple, Speedy, Secure, and Serverless Link Shortener with Analytics, Running Entirely on Cloudflare.**

[Website](https://sink.cool) · [Documentation](https://docs.sink.cool) · [API Reference](https://sink.cool/_docs/scalar)

<a href="https://trendshift.io/repositories/20331" target="_blank">
  <img
    src="https://trendshift.io/api/badge/repositories/20331"
    alt="miantiao-me/Sink | Trendshift"
    width="250"
    height="55"
  />
</a>
<a href="https://news.ycombinator.com/item?id=40843683" target="_blank">
  <img
    src="https://hackernews-badge.vercel.app/api?id=40843683"
    alt="Featured on Hacker News"
    width="250"
    height="55"
  />
</a>
<a href="https://hellogithub.com/repository/57771fd91d1542c7a470959b677a9944" target="_blank">
  <img
    src="https://abroad.hellogithub.com/v1/widgets/recommend.svg?rid=57771fd91d1542c7a470959b677a9944&claim_uid=qi74Zp23wYKeAVB&theme=neutral"
    alt="Featured｜HelloGitHub"
    width="250"
    height="55"
  />
</a>
<a href="https://www.uneed.best/tool/sink" target="_blank">
  <img
    src="https://www.uneed.best/POTW1.png"
    alt="Uneed Badge"
    width="250"
    height="55"
  />
</a>

[<img src="https://devin.ai/assets/deepwiki-badge.png" alt="DeepWiki" height="20"/>](https://deepwiki.com/miantiao-me/Sink)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare%20Workers-F69652?style=flat&logo=cloudflareworkers&logoColor=white)
![License](https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat)

![Sink analytics dashboard](./docs/public/images/sink.cool_dashboard.png)

---

## ✨ What You Can Do

- **🔗 Shorten URLs on Your Own Domain:** Create clean short links under one or multiple custom domains with optional case-sensitive slugs and UTM tracking.
- **📈 Understand Your Traffic:** Explore visit & visitor trends, 7×24 activity heatmaps, country maps, UTM attribution, and 15-dimension breakdowns.
- **🌍 Watch Traffic Live:** Follow recent visits on an interactive 3D/2D globe with city pulses and event streams.
- **☁️ Run Without Maintaining Servers:** Deploy directly to your own Cloudflare account with zero VPS overhead.
- **🪄 AI Slug & Preview Generation:** Optionally generate readable slugs and OpenGraph titles/descriptions from any destination URL.
- **⏰ Control Every Link:** Set expiration dates, password protection, unsafe-link warning pages, URL cloaking, or optional reverse proxying.
- **📱 Smart Routing:** Redirect visitors automatically by device (iOS / Android) or country.
- **🖼️ Custom Social Previews & QR Codes:** Customize OpenGraph cards and generate styled QR codes for sharing.
- **🛡️ Team Ready & Portable:** Protect your dashboard with a site token or Cloudflare Access SSO, check broken links in bulk, import/export JSON, and export analytics to CSV.
- **🌐 Multi-language:** Built-in localization across 12 languages for both the dashboard and redirect pages.

> [!TIP]
> **Who is Sink for?**
>
> Sink is built for **individuals and small teams** who want a fast, self-hosted link shortener on Cloudflare.
>
> Looking for a managed service with multi-team workspaces and SLA? Try **[S.EE](https://sink.cool/see)**.
>
> Prefer running on your own Node.js server or Docker instead of Cloudflare? Check out our sibling edition, **[Slite](https://github.com/miantiao-me/Slite)**.

## 📱 Clients & Integrations

Use your self-hosted Sink instance from anywhere.

### Official

Join [sink-android-testers](https://groups.google.com/g/sink-android-testers) before installing the Android app.

| <a href="https://sink.cool/ios"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/devicon/apple.svg?height=40&color=%23ffffff" /><img alt="iOS" src="https://api.iconify.design/devicon/apple.svg?height=40" height="40" /></picture></a> | <a href="https://sink.cool/android"><img alt="Android" src="https://api.iconify.design/devicon/android.svg?height=40" height="40" /></a> | <a href="https://sink.cool/chrome"><img alt="Chrome, Edge & Arc" src="https://api.iconify.design/devicon/chrome.svg?height=40" height="40" /></a> | <a href="https://sink.cool/firefox"><img alt="Firefox" src="https://api.iconify.design/devicon/firefox.svg?height=40" height="40" /></a> |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------: |
|                                                                                                                        [App Store](https://sink.cool/ios)                                                                                                                        |                                                 [Google Play](https://sink.cool/android)                                                 |                                                   [Chrome Web Store](https://sink.cool/chrome)                                                    |                                               [Firefox Add-ons](https://sink.cool/firefox)                                               |

### Community

- [Raycast-Sink](https://github.com/foru17/raycast-sink) — Raycast extension
- [Apple Shortcuts](https://s.search1api.com/sink001) — Apple Shortcuts
- [Sink Tool](https://chromewebstore.google.com/detail/sink-tool/ddjddgjhkkpcgffnlbigbinddjldpnkn) ([GitHub](https://github.com/zhuzhuyule/sink-extension)) — Browser extension with link workspace, analytics, and QR studio
- [Sink Quick Shorten](https://chromewebstore.google.com/detail/sink-quick-shorten/emlojomjpenjgkaphajcokijobpkejih) — Chrome extension

## 🪧 Live Demo

Try the interactive demo at [Sink.Cool](https://sink.cool/dashboard) with the Site Token below:

```txt
Site Token: SinkCool
```

<details>
  <summary><b>Screenshots</b></summary>
  <img alt="Links" src="./docs/public/images/sink.cool_dashboard_links.png"/>
  <img alt="Link Analytics" src="./docs/public/images/sink.cool_dashboard_link_slug.png"/>
  <img alt="Realtime" src="./docs/public/images/sink.cool_dashboard_realtime.png"/>
</details>

## 🚀 Getting Started

- **Deploy to Cloudflare Workers:** Follow the [Quick Start & Deployment Guide](https://docs.sink.cool/deployment/workers) (or watch the [video tutorial](https://www.youtube.com/watch?v=MkU23U2VE9E)).
- **Configure Your Instance:** Set tokens, custom domains, redirects, webhooks, and Cloudflare Access in the [Configuration Docs](https://docs.sink.cool/configuration/).
- **Automate with the REST API:** Browse the [API Docs](https://docs.sink.cool/api/) or test live endpoints in the [Scalar API Reference](https://sink.cool/_docs/scalar).
- **Need Help?** Check the [Troubleshooting & FAQs](https://docs.sink.cool/faqs).

## 🧰 Connect AI Assistants (MCP)

Sink includes a built-in MCP endpoint at `POST /api/mcp` so AI assistants can create, search, update, tag, and analyze your short links directly.

> Replace the domain and bearer token below with your own Sink instance URL and `SINK_SITE_TOKEN`.

```sh
claude mcp add --transport http sink https://sink.cool/api/mcp --header "Authorization: Bearer SinkCool"
```

Or add it to any MCP-compatible client:

```json
{
  "mcpServers": {
    "sink": {
      "type": "http",
      "url": "https://sink.cool/api/mcp",
      "headers": {
        "Authorization": "Bearer SinkCool"
      }
    }
  }
}
```

See the [Integrations & MCP documentation](https://docs.sink.cool/integrations/) for the complete tool list.

## 💖 Credits

1. [**Cloudflare**](https://www.cloudflare.com/) — Serverless Workers, D1, KV, R2, Analytics Engine, and Workers AI.
2. [**Bklit**](https://bklit.com/) / [**Bklit UI**](https://github.com/bklit/bklit-ui) — Design inspiration, chart components, and React Native Skia visualizations across Sink clients.
3. [**Astroship**](https://astroship.web3templates.com/)
4. [**Tailark**](https://tailark.com/)

## 📄 License

[AGPL-3.0-only](LICENSE) © [miantiao-me](https://github.com/miantiao-me)

## ☕ Sponsor

1. [Follow Me on X (Twitter)](https://404.li/x)
2. [Become a sponsor on GitHub](https://github.com/sponsors/miantiao-me)

---

<sub>Contributing or developing locally? See [AGENTS.md](./AGENTS.md) and [DESIGN.md](./DESIGN.md).</sub>
