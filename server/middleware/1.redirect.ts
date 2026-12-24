import { defineMiddleware } from 'nitro'
import type { H3Event } from 'nitro/h3'
import {
  createError,
  getHeader,
  getQuery,
  getRequestHost,
  getRequestProtocol,
  readBody,
  sendRedirect,
  setHeader,
} from 'nitro/h3'
import { parsePath, withQuery } from 'ufo'

import { APP_CONFIG } from '#shared/config/app'
import type { Link } from '#shared/schemas/link'
import { isHttpUrl } from '#shared/utils/domain'

import { getRuntimeConfig, type ServerRuntimeConfig } from '../config/runtime'
import {
  type AccessLogResult,
  collectAccessLog,
  getNormalizedRequestHost,
  writeAccessLog,
} from '../services/analytics/access-log'
import { proxyLinkRequest } from '../services/link-proxy'
import { getLink } from '../services/link-store'
import { getCloudflareContext } from '../utils/bindings'
import { verifyLinkPassword } from '../utils/link-password'
import { type RedirectLocale, resolveRedirectLocale } from '../utils/redirect-i18n'
import {
  generateCloakingHtml,
  generateNoOgHtml,
  generateOgHtml,
  generatePasswordHtml,
  generateUnsafeWarningHtml,
} from '../utils/template'
import { queueLinkClickedWebhook } from '../utils/webhook'

const SOCIAL_BOTS = [
  'applebot',
  'bluesky',
  'discordbot',
  'embedly',
  'facebot',
  'facebookexternalhit',
  'kakaotalk-scrap',
  'line-poker',
  'linkedinbot',
  'linkexpanding',
  'mastodon',
  'meta-externalagent',
  'pinterestbot',
  'redditbot',
  'skypeuripreview',
  'slackbot',
  'slackbot-linkexpanding',
  'snapchat',
  'telegrambot',
  'tiktok',
  'twitterbot',
  'viber',
  'vkshare',
  'whatsapp',
]

const APPLE_DEVICE_UA_MARKERS = ['iphone', 'ipad', 'ipod', 'crios']

type GateDecision = { kind: 'passed'; viaForm: boolean } | { kind: 'challenge'; html: string }

function isSocialBot(userAgent: string): boolean {
  const ua = userAgent.toLowerCase()
  return SOCIAL_BOTS.some((bot) => ua.includes(bot))
}

function getDeviceRedirectUrl(userAgent: string, link: Link): string | null {
  if (!link.apple && !link.google) return null

  const ua = userAgent.toLowerCase()
  if (link.google && ua.includes('android')) return link.google
  if (link.apple && APPLE_DEVICE_UA_MARKERS.some((marker) => ua.includes(marker))) return link.apple
  return null
}

function sendNoStoreHtml(event: H3Event, html: string): string {
  setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setHeader(event, 'Cache-Control', 'no-store')
  return html
}

async function resolveMatchedLink(
  event: H3Event,
  slug: string,
  runtimeConfig: ServerRuntimeConfig,
): Promise<Link | null> {
  const { caseSensitive, linkCacheTtl } = runtimeConfig
  const lowerCaseSlug = slug.toLowerCase()
  let link = await getLink(event, caseSensitive ? slug : lowerCaseSlug, linkCacheTtl)

  if (!caseSensitive && !link && lowerCaseSlug !== slug) {
    console.log('original slug fallback:', `slug:${slug} lowerCaseSlug:${lowerCaseSlug}`)
    link = await getLink(event, slug, linkCacheTtl)
  }

  if (link?.domain && link.domain.toLowerCase() !== getNormalizedRequestHost(event)) {
    return null
  }

  return link
}

async function evaluateLinkGate(
  event: H3Event,
  slug: string,
  link: Link,
  finalTargetUrl: string,
): Promise<GateDecision> {
  let locale: RedirectLocale | undefined
  const getLocale = () => {
    locale ??= resolveRedirectLocale(event)
    return locale
  }
  const headerPassword = getHeader(event, 'x-link-password')
  const headerConfirmed = getHeader(event, 'x-link-confirm') === 'true'

  if (link.password) {
    if (headerPassword) {
      if (!(await verifyLinkPassword(headerPassword, link.password))) {
        throw createError({ status: 403, statusText: 'Incorrect password' })
      }
      if (link.unsafe && !headerConfirmed) {
        throw createError({
          status: 403,
          statusText: 'Unsafe link: confirmation required (set x-link-confirm: true header)',
        })
      }
      return { kind: 'passed', viaForm: false }
    }

    if (event.req.method !== 'POST') {
      return {
        kind: 'challenge',
        html: generatePasswordHtml(slug, { locale: getLocale(), favicon: link.favicon }),
      }
    }

    const body = await readBody<{ password?: unknown; confirm?: unknown }>(event)
    const submittedPassword = typeof body?.password === 'string' ? body.password : ''

    if (!(await verifyLinkPassword(submittedPassword, link.password))) {
      return {
        kind: 'challenge',
        html: generatePasswordHtml(slug, {
          hasError: true,
          locale: getLocale(),
          favicon: link.favicon,
        }),
      }
    }

    if (link.unsafe && body?.confirm !== 'true') {
      return {
        kind: 'challenge',
        html: generateUnsafeWarningHtml(slug, finalTargetUrl, {
          password: submittedPassword || undefined,
          locale: getLocale(),
          favicon: link.favicon,
        }),
      }
    }

    return { kind: 'passed', viaForm: true }
  }

  if (headerConfirmed) return { kind: 'passed', viaForm: false }

  if (event.req.method === 'POST') {
    const body = await readBody<{ confirm?: unknown }>(event)
    if (body?.confirm === 'true') return { kind: 'passed', viaForm: true }
  }

  return {
    kind: 'challenge',
    html: generateUnsafeWarningHtml(slug, finalTargetUrl, {
      locale: getLocale(),
      favicon: link.favicon,
    }),
  }
}

function recordLinkAccess(event: H3Event, link: Link): void {
  event.context.link = link
  let accessLogResult: AccessLogResult | undefined
  try {
    accessLogResult = collectAccessLog(event)
  } catch {
    console.error({ event: 'access_log.collection.failed' })
  }

  if (!accessLogResult) return

  try {
    writeAccessLog(event, accessLogResult.logs)
  } catch {
    console.error({ event: 'access_log.write.failed' })
  }

  try {
    queueLinkClickedWebhook(event, accessLogResult.click, link)
  } catch {
    console.error({ event: 'webhook.scheduling.failed' })
  }
}

function deliverLinkResponse(
  event: H3Event,
  link: Link,
  options: {
    userAgent: string
    targetUrl: string
    deviceRedirectUrl: string | null
    finalTargetUrl: string
    viaForm: boolean
    runtimeConfig: ServerRuntimeConfig
  },
) {
  const { userAgent, targetUrl, deviceRedirectUrl, finalTargetUrl, viaForm, runtimeConfig } =
    options
  const shouldDisableOg = link.disableOg ?? runtimeConfig.disableOg
  const socialBot = Boolean(shouldDisableOg || link.title || link.image) && isSocialBot(userAgent)

  if (socialBot && shouldDisableOg) {
    setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
    return sendNoStoreHtml(event, generateNoOgHtml())
  }

  if (deviceRedirectUrl) {
    if (runtimeConfig.redirectNoStore) setHeader(event, 'Cache-Control', 'no-store')
    return sendRedirect(event, finalTargetUrl, runtimeConfig.redirectStatusCode)
  }

  const getBaseUrl = () => `${getRequestProtocol(event)}://${getRequestHost(event)}`

  if (socialBot && (link.title || link.image)) {
    setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
    return generateOgHtml(link, targetUrl, getBaseUrl())
  }

  // Reverse proxying is opt-in per link AND requires the instance flag
  // (SINK_LINK_PROXY_ENABLED). With the flag off, stored proxy links
  // keep their data and degrade to plain redirects.
  if (link.proxy && runtimeConfig.public.linkProxyEnabled) {
    return proxyLinkRequest(event, finalTargetUrl, {
      method: viaForm ? 'GET' : event.req.method,
      privateCache: Boolean(link.password || link.unsafe),
    })
  }

  if (link.cloaking && isHttpUrl(targetUrl)) {
    setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
    setHeader(event, 'Cache-Control', 'no-store, private')
    return generateCloakingHtml(link, targetUrl, getBaseUrl(), { disableOg: shouldDisableOg })
  }

  if (runtimeConfig.redirectNoStore) setHeader(event, 'Cache-Control', 'no-store')
  return sendRedirect(event, finalTargetUrl, runtimeConfig.redirectStatusCode)
}

export default defineMiddleware(async (event) => {
  const pathname = event.url.pathname
  const { pathname: slug } = parsePath(pathname.replace(/^\/|\/$/g, ''))
  const { slugRegex, reserveSlug } = APP_CONFIG
  const runtimeConfig = getRuntimeConfig(event)
  const { notFoundRedirect, redirectWithQuery } = runtimeConfig
  const homeURL = runtimeConfig.public.homeURL
  const cloudflare = getCloudflareContext(event)

  if (pathname === '/' && homeURL) return sendRedirect(event, homeURL, 302)

  // Bypass redirect check for notFoundRedirect path to prevent infinite loop
  if (notFoundRedirect && pathname === notFoundRedirect) return

  const isReserved = (reserveSlug as readonly string[]).includes(slug)

  if (slug && !isReserved && slugRegex.test(slug) && cloudflare) {
    const link = await resolveMatchedLink(event, slug, runtimeConfig)
    if (!link) {
      if (notFoundRedirect) return sendRedirect(event, notFoundRedirect, 302)
      if (getHeader(event, 'accept')?.includes('text/html')) return
      throw createError({ status: 404, statusText: 'Link not found' })
    }

    const userAgent = getHeader(event, 'user-agent') || ''
    const shouldRedirectWithQuery = link.redirectWithQuery ?? redirectWithQuery
    const country = cloudflare.cf?.country
    const rawTarget =
      country && typeof country === 'string' && link.geo?.[country.toUpperCase()]
        ? link.geo[country.toUpperCase()]!
        : link.url
    const targetUrl = shouldRedirectWithQuery
      ? withQuery(rawTarget, getQuery(event) as Record<string, string>)
      : rawTarget
    const deviceRedirectUrl = getDeviceRedirectUrl(userAgent, link)
    const finalTargetUrl = deviceRedirectUrl ?? targetUrl

    let viaForm = false
    if (link.password || link.unsafe) {
      const gate = await evaluateLinkGate(event, slug, link, finalTargetUrl)
      if (gate.kind === 'challenge') return sendNoStoreHtml(event, gate.html)
      viaForm = gate.viaForm
    }

    recordLinkAccess(event, link)

    return deliverLinkResponse(event, link, {
      userAgent,
      targetUrl,
      deviceRedirectUrl,
      finalTargetUrl,
      viaForm,
      runtimeConfig,
    })
  }

  // A single-segment path that fails slugRegex (for example `/!` or `/%C3%A4`) can never be
  // a short link, so it is an unknown short code too. Paths with more segments, a file
  // extension or a leading underscore are left to the app, its assets and public files.
  if (
    notFoundRedirect &&
    slug &&
    !slug.includes('/') &&
    !slug.startsWith('_') &&
    !/\.\w+$/.test(slug) &&
    !isReserved &&
    !slugRegex.test(slug)
  ) {
    return sendRedirect(event, notFoundRedirect, 302)
  }
})
