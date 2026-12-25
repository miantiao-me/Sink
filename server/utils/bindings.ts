import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

const REQUEST_D1_SESSION = Symbol('sink.d1Session')
const REQUEST_DRIZZLE = Symbol('sink.drizzle')

export interface CloudflareRuntimeContext {
  env: Cloudflare.Env
  context?: ExecutionContext
  cf?: IncomingRequestCfProperties
}

type RequestWithCloudflare = Request & {
  cf?: IncomingRequestCfProperties
  runtime?: {
    name?: string
    cloudflare?: {
      env?: Cloudflare.Env
      context?: ExecutionContext
      request?: Request<unknown, IncomingRequestCfProperties>
    }
  }
}

export function getCloudflareContext(event: H3Event): CloudflareRuntimeContext | undefined {
  const req = event.req as RequestWithCloudflare | undefined
  const runtimeCf = req?.runtime?.cloudflare
  if (runtimeCf?.env) {
    return {
      env: runtimeCf.env,
      context: runtimeCf.context,
      cf: req?.cf ?? runtimeCf.request?.cf,
    }
  }

  const legacyCf = event.context?.cloudflare
  if (legacyCf?.env) {
    return {
      env: legacyCf.env,
      context: legacyCf.context,
      cf: legacyCf.request?.cf ?? req?.cf,
    }
  }

  return undefined
}

export function getCloudflareEnv(event: H3Event): Cloudflare.Env | undefined {
  return getCloudflareContext(event)?.env
}

/**
 * Cloudflare bindings are absent when the request runs outside a Worker, or when
 * the dev platform proxy starts without them. `Cloudflare.Env` types them as
 * always present, so every binding read goes through an accessor here.
 */
export function requireCloudflareEnv(event: H3Event): Cloudflare.Env {
  const env = getCloudflareEnv(event)
  if (!env) {
    throw createError({
      status: 503,
      statusText: 'Cloudflare bindings unavailable',
    })
  }

  return env
}

/** D1 is the authoritative link store, so a missing binding has no fallback. */
export function requireD1Database(env: Cloudflare.Env): D1Database {
  if (!env.DB) {
    throw createError({
      status: 503,
      statusText: 'D1 binding not configured',
    })
  }

  return env.DB
}

/**
 * Returns a request-scoped D1 session (`first-primary` when supported) shared across
 * all queries, raw SQL, and batches within the same request to prevent read-after-write drift.
 */
export function getRequestD1Session(event: H3Event): D1Database | D1DatabaseSession {
  const ctx = event.context as Record<symbol, unknown>
  const existing = ctx[REQUEST_D1_SESSION] as D1Database | D1DatabaseSession | undefined
  if (existing) return existing

  const db = requireD1Database(requireCloudflareEnv(event))
  // Local Miniflare D1 does not expose `withSession` yet.
  const session = typeof db.withSession === 'function' ? db.withSession('first-primary') : db
  ctx[REQUEST_D1_SESSION] = session
  return session
}

export function getRequestDrizzle(event: H3Event) {
  const ctx = event.context as Record<symbol, unknown>
  const existing = ctx[REQUEST_DRIZZLE] as ReturnType<typeof drizzle> | undefined
  if (existing) return existing

  // Drizzle's D1 driver uses `prepare()` and `batch()`, both supported by `D1DatabaseSession`.
  const instance = drizzle(getRequestD1Session(event) as D1Database)
  ctx[REQUEST_DRIZZLE] = instance
  return instance
}

/**
 * KV is a read cache, so callers on the redirect path degrade to D1 instead of
 * failing. Use {@link requireKvNamespace} where KV holds data D1 does not.
 */
export function getKvNamespace(env: Cloudflare.Env): KVNamespace | null {
  return env.KV ?? null
}

export function requireKvNamespace(env: Cloudflare.Env): KVNamespace {
  if (!env.KV) {
    throw createError({
      status: 503,
      statusText: 'KV binding not configured',
    })
  }

  return env.KV
}
