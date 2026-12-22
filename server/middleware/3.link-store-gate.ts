import { defineMiddleware } from 'nitro'

import { assertLinkStoreReady } from '../services/link-store/migration'

// Only routes that read or write the link store are gated; AI helpers, the
// migration endpoints themselves, and unrelated APIs (verify, config, MCP, stats)
// keep working while the KV-to-D1 migration is pending.
const LINK_STORE_ROUTES =
  /^\/api\/link\/(?:check|count|create|delete|edit|export|import|list|owner|owners|query|search|tags|upsert)\/?$/

export default defineMiddleware(async (event) => {
  if (LINK_STORE_ROUTES.test(event.url.pathname)) await assertLinkStoreReady(event)
})
