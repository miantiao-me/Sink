declare module 'nitro/h3' {
  interface H3EventContext {
    authMethod?: import('./auth').AuthMethod
    userID?: string
    userEmail?: string
    link?: import('../schemas/link').Link
    cloudflare?: {
      request?: Request<unknown, IncomingRequestCfProperties>
      env: Cloudflare.Env
      context: ExecutionContext
    }
  }
}

declare module 'h3' {
  interface H3EventContext {
    authMethod?: import('./auth').AuthMethod
    userID?: string
    userEmail?: string
    link?: import('../schemas/link').Link
    cloudflare?: {
      request?: Request<unknown, IncomingRequestCfProperties>
      env: Cloudflare.Env
      context: ExecutionContext
    }
  }
}

declare global {
  namespace Cloudflare {
    interface Env {
      // New SINK_* runtime variables
      SINK_SITE_TOKEN?: string
      SINK_OUTBOUND_TRUSTED_ORIGINS?: string
      SINK_CF_ACCESS_TEAM_DOMAIN?: string
      SINK_CF_ACCESS_AUD?: string
      SINK_ADMIN_EMAILS?: string
      SINK_REDIRECT_STATUS_CODE?: string
      SINK_LINK_CACHE_TTL?: string
      SINK_REDIRECT_WITH_QUERY?: string
      SINK_REDIRECT_NO_STORE?: string
      SINK_HOME_URL?: string
      SINK_CF_ACCOUNT_ID?: string
      SINK_CF_API_TOKEN?: string
      SINK_DATASET?: string
      SINK_AI_MODEL?: string
      SINK_AI_PROMPT?: string
      SINK_AI_OG_PROMPT?: string
      SINK_CASE_SENSITIVE?: string
      SINK_IMPORT_REQUEST_LIMIT?: string
      SINK_LIST_QUERY_LIMIT?: string
      SINK_DISABLE_BOT_ACCESS_LOG?: string
      SINK_DISABLE_AUTO_BACKUP?: string
      SINK_DISABLE_OG?: string
      SINK_EXPIRED_LINK_RETENTION_DAYS?: string
      SINK_NOT_FOUND_REDIRECT?: string
      SINK_SAFE_BROWSING_DOH?: string
      SINK_WEBHOOK_URL?: string
      SINK_WEBHOOK_SECRET?: string
      SINK_PREVIEW_MODE?: string
      SINK_SLUG_DEFAULT_LENGTH?: string
      SINK_KV_BATCH_LIMIT?: string
      SINK_MAX_URL_LENGTH?: string
      SINK_DOMAINS?: string
      SINK_LINK_PROXY_ENABLED?: string

      // Legacy NUXT_* / NUXT_PUBLIC_* runtime variable fallbacks
      NUXT_SITE_TOKEN?: string
      NUXT_OUTBOUND_TRUSTED_ORIGINS?: string
      NUXT_CF_ACCESS_TEAM_DOMAIN?: string
      NUXT_CF_ACCESS_AUD?: string
      NUXT_ADMIN_EMAILS?: string
      NUXT_REDIRECT_STATUS_CODE?: string
      NUXT_LINK_CACHE_TTL?: string
      NUXT_REDIRECT_WITH_QUERY?: string
      NUXT_REDIRECT_NO_STORE?: string
      NUXT_HOME_URL?: string
      NUXT_CF_ACCOUNT_ID?: string
      NUXT_CF_API_TOKEN?: string
      NUXT_DATASET?: string
      NUXT_AI_MODEL?: string
      NUXT_AI_PROMPT?: string
      NUXT_AI_OG_PROMPT?: string
      NUXT_CASE_SENSITIVE?: string
      NUXT_IMPORT_REQUEST_LIMIT?: string
      NUXT_LIST_QUERY_LIMIT?: string
      NUXT_DISABLE_BOT_ACCESS_LOG?: string
      NUXT_DISABLE_AUTO_BACKUP?: string
      NUXT_DISABLE_OG?: string
      NUXT_EXPIRED_LINK_RETENTION_DAYS?: string
      NUXT_NOT_FOUND_REDIRECT?: string
      NUXT_SAFE_BROWSING_DOH?: string
      NUXT_WEBHOOK_URL?: string
      NUXT_WEBHOOK_SECRET?: string
      NUXT_PUBLIC_PREVIEW_MODE?: string
      NUXT_PUBLIC_SLUG_DEFAULT_LENGTH?: string
      NUXT_PUBLIC_KV_BATCH_LIMIT?: string
      NUXT_PUBLIC_MAX_URL_LENGTH?: string
      NUXT_PUBLIC_HOME_URL?: string
      NUXT_PUBLIC_DOMAINS?: string
      NUXT_PUBLIC_LINK_PROXY_ENABLED?: string
    }
  }
}

export {}
