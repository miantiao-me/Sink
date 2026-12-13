---
title: Analytics and Realtime
description: Turn on visit analytics, read charts and logs, understand near-realtime view, exclude bots, and export CSV.
---

# Analytics and Realtime

Analytics is **optional**. Without it, short links, login, and link management still work — charts, logs, and realtime stay empty.

## Workers

The default deployment writes visits through `ANALYTICS` and reads them through [`ANALYTICS_SQL`](https://developers.cloudflare.com/analytics/sql-api/workers-binding/) in the same Cloudflare account. Wrangler 4.145.0 or later configures both bindings. You can omit `NUXT_CF_ACCOUNT_ID` and `NUXT_CF_API_TOKEN`.

The dataset defaults to `sink`. For a custom dataset, set `DEPLOY_ANALYTICS_DATASET` at build time and `NUXT_DATASET` at runtime to the same name.

## Pages

Under **Settings → Bindings**, add an Analytics Engine dataset named `sink` with the variable name `ANALYTICS`. If you choose another dataset, set `NUXT_DATASET` to match.

Without an `ANALYTICS_SQL` binding, Sink queries the Cloudflare SQL API over HTTPS. Set both runtime variables.

1. **Account ID** — set `NUXT_CF_ACCOUNT_ID` to the Cloudflare account that hosts this app (Dashboard sidebar → account name, or the URL after you log in)

2. **API token** — set `NUXT_CF_API_TOKEN` as an encrypted secret:
   - Cloudflare dashboard → profile icon → **My Profile** → **API Tokens** → **Create Token** → **Custom Token**
   - Permission: **Account → Account Analytics → Read** only
   - Prefer limiting the token to that same account

## What you can see

Successful visits feed counters, charts, heatmaps, recent events, and locations. Filter by link, time, country, browser, OS, device, and referrer.

Numbers can be **approximate** (Cloudflare samples high traffic). Low traffic can look uneven for the same reason.

To hide detected bots from stats and [click webhooks](/configuration/webhooks), set `NUXT_DISABLE_BOT_ACCESS_LOG=true`.

## UTM attribution

Share `/event?utm_source=wechat&utm_campaign=spring` and `/event?utm_source=xhs&utm_campaign=spring` to compare two posters for the same event. Sink reads these two parameters from the incoming short link even when query forwarding is off. Tags on the destination URL do not count. Click webhooks are unchanged.

In **UTM Source** or **UTM Campaign**, select a value to filter the dashboard. Combine both filters, share the resulting dashboard URL, or clear each filter separately. **(None)** includes untagged visits and visits recorded before tracking began.

Sink uses the first occurrence of each parameter, removes control characters, trims whitespace, and keeps up to 128 UTF-16 code units per value. Matching is case-sensitive and treats commas as part of the value.

## Near-realtime page

::: tip Not a live stream
This page does **not** use WebSocket. It refreshes about every 10 seconds and plays new events at about one per second. Pause or a hidden tab stops playback. Treat it as a live-looking overview, not a perfect event feed.
:::

## Export

Download filtered stats as CSV from the dashboard or the stats export API (slug, URL, viewers, views, referrers).

Link JSON export is separate — see [Import and Export](./import-export).
