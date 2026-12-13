import type { H3Event } from 'h3'
import type { AccessLogFields } from './analytics-fields'
import { parseAcceptLanguage } from 'intl-parse-accept-language'
import { UAParser } from 'ua-parser-js'
import {
  CLIs,
  Crawlers,
  Emails,
  ExtraDevices,
  Fetchers,
  InApps,
  MediaPlayers,
  Vehicles,
} from 'ua-parser-js/extensions'
import { parseURL } from 'ufo'
import { UTM_MAX_LENGTH } from '#shared/schemas/analytics'
import { normalizeDomain } from '#shared/utils/domain'
import { getFlag } from '#shared/utils/flag'
import { blobFields, doubleFields } from './analytics-fields'

export interface WebhookClickContext {
  country: string
  region: string
  city: string
  device: string
  browser: string
  os: string
  referer: string
}

export interface AccessLogResult {
  logs: AccessLogFields
  click: WebhookClickContext
}

function getCountryName(country?: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(country || 'WD') || 'Worldwide'
  }
  catch {
    return 'Worldwide'
  }
}

function normalizeUtm(value: string | null): string {
  return value?.replace(/\p{Cc}/gu, '').trim().slice(0, UTM_MAX_LENGTH).toWellFormed().trimEnd() ?? ''
}

export function collectAccessLog(event: H3Event): AccessLogResult | undefined {
  const ip = getHeader(event, 'cf-connecting-ip') || getHeader(event, 'x-real-ip') || getRequestIP(event, { xForwardedFor: true })

  const { host: referer } = parseURL(getHeader(event, 'referer'))

  const acceptLanguage = getHeader(event, 'accept-language') || ''
  const language = (parseAcceptLanguage(acceptLanguage) || [])[0]

  const userAgent = getHeader(event, 'user-agent') || ''
  const uaInfo = (new UAParser(userAgent, {

    // @ts-expect-error
    browser: [Crawlers.browser || [], CLIs.browser || [], Emails.browser || [], Fetchers.browser || [], InApps.browser || [], MediaPlayers.browser || [], Vehicles.browser || []].flat(),

    // @ts-expect-error
    device: [ExtraDevices.device || []].flat(),
  })).getResult()

  const { cloudflare } = event.context
  const { request: { cf } } = cloudflare
  const link = event.context.link || {}

  const isBot = cf?.botManagement?.verifiedBot
    || ['crawler', 'fetcher'].includes(uaInfo?.browser?.type || '')
    || ['spider', 'bot'].includes(uaInfo?.browser?.name?.toLowerCase() || '')

  const { disableBotAccessLog } = useRuntimeConfig(event)
  if (isBot && disableBotAccessLog) {
    console.log('bot access log disabled:', userAgent)
    return
  }

  const countryName = getCountryName(cf?.country)
  const rawHost = getRequestHost(event)
  const domain = normalizeDomain(`${getRequestProtocol(event)}://${rawHost}`) ?? rawHost.toLowerCase()
  const params = event.path.includes('?') ? getRequestURL(event).searchParams : undefined
  const logs = {
    url: link.url,
    slug: link.slug,
    ua: userAgent,
    ip,
    referer,
    country: cf?.country,
    region: `${getFlag(cf?.country)} ${[cf?.region, countryName].filter(Boolean).join(',')}`,
    city: `${getFlag(cf?.country)} ${[cf?.city, countryName].filter(Boolean).join(',')}`,
    timezone: cf?.timezone,
    language,
    os: uaInfo?.os?.name,
    browser: uaInfo?.browser?.name,
    browserType: uaInfo?.browser?.type,
    device: uaInfo?.device?.model,
    deviceType: uaInfo?.device?.type,
    COLO: cf?.colo,
    domain,
    utm_source: params ? normalizeUtm(params.get('utm_source')) : '',
    utm_campaign: params ? normalizeUtm(params.get('utm_campaign')) : '',

    // For RealTime Globe
    latitude: Number(cf?.latitude || getHeader(event, 'cf-iplatitude') || 0),
    longitude: Number(cf?.longitude || getHeader(event, 'cf-iplongitude') || 0),
  }

  return {
    logs,
    click: {
      country: cf?.country || '',
      region: cf?.region || '',
      city: cf?.city || '',
      device: uaInfo?.device?.type || uaInfo?.device?.model || '',
      browser: uaInfo?.browser?.name || '',
      os: uaInfo?.os?.name || '',
      referer: referer || '',
    },
  }
}

export function writeAccessLog(event: H3Event, accessLogs: AccessLogFields): void {
  const { cloudflare } = event.context
  const link = event.context.link || {}

  if (process.env.NODE_ENV === 'production') {
    const analytics = cloudflare.env.ANALYTICS
    if (!analytics)
      return

    analytics.writeDataPoint({
      indexes: [link.id], // only one index
      blobs: blobFields.map(field => accessLogs[field] || ''),
      doubles: doubleFields.map(field => accessLogs[field] || 0),
    })
    return
  }

  console.log('access logs:', accessLogs)
}
