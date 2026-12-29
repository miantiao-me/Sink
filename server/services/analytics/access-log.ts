import { parseAcceptLanguage } from 'intl-parse-accept-language'
import type { H3Event } from 'nitro/h3'
import {
  getHeader,
  getRequestHost,
  getRequestIP,
  getRequestProtocol,
  getRequestURL,
} from 'nitro/h3'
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

import { getRuntimeConfig } from '../../config/runtime'
import { getCloudflareContext } from '../../utils/bindings'
import type { AccessLogFields } from './fields'
import { blobFields, doubleFields } from './fields'
import { classifyTraffic, trafficTypes, type TrafficType } from './traffic'

export interface WebhookClickContext {
  trafficType?: TrafficType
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

const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' })

function getExtList(ext: unknown, key: 'browser' | 'device') {
  return ((ext as Record<string, unknown[]> | undefined)?.[key] ?? []) as never[]
}

const UA_EXTENSIONS = {
  browser: [
    ...getExtList(Crawlers, 'browser'),
    ...getExtList(CLIs, 'browser'),
    ...getExtList(Emails, 'browser'),
    ...getExtList(Fetchers, 'browser'),
    ...getExtList(InApps, 'browser'),
    ...getExtList(MediaPlayers, 'browser'),
    ...getExtList(Vehicles, 'browser'),
  ],
  device: [...getExtList(ExtraDevices, 'device')],
}

export function getNormalizedRequestHost(event: H3Event): string {
  const rawHost = getRequestHost(event)
  return normalizeDomain(`${getRequestProtocol(event)}://${rawHost}`) ?? rawHost.toLowerCase()
}

function getCountryName(country?: string): string {
  try {
    return REGION_NAMES.of(country || 'WD') || 'Worldwide'
  } catch {
    return 'Worldwide'
  }
}

function normalizeUtm(value: string | null): string {
  return (
    value
      ?.replace(/\p{Cc}/gu, '')
      .trim()
      .slice(0, UTM_MAX_LENGTH)
      .toWellFormed()
      .trimEnd() ?? ''
  )
}

export function collectAccessLog(event: H3Event): AccessLogResult | undefined {
  const ip =
    getHeader(event, 'cf-connecting-ip') ||
    getHeader(event, 'x-real-ip') ||
    getRequestIP(event, { xForwardedFor: true })

  const { host: referer } = parseURL(getHeader(event, 'referer'))

  const acceptLanguage = getHeader(event, 'accept-language') || ''
  const language = (parseAcceptLanguage(acceptLanguage) || [])[0]

  const userAgent = getHeader(event, 'user-agent') || ''
  const uaInfo = new UAParser(userAgent, UA_EXTENSIONS).getResult()

  const cloudflare = getCloudflareContext(event)
  const cf = cloudflare?.cf
  const link = event.context.link || ({} as { id?: string; url?: string; slug?: string })

  const isBot =
    (cf as { botManagement?: { verifiedBot?: boolean } } | undefined)?.botManagement?.verifiedBot ||
    ['crawler', 'fetcher'].includes(uaInfo?.browser?.type || '') ||
    ['spider', 'bot'].includes(uaInfo?.browser?.name?.toLowerCase() || '')

  const { disableBotAccessLog } = getRuntimeConfig(event)
  const trafficType = classifyTraffic(event.req, userAgent, isBot)
  if (trafficType !== 'regular' && disableBotAccessLog) return

  const country = typeof cf?.country === 'string' ? cf.country : undefined
  const countryName = getCountryName(country)
  const domain = getNormalizedRequestHost(event)
  const requestUrl = getRequestURL(event)
  const params = requestUrl.search ? requestUrl.searchParams : undefined
  const logs = {
    trafficCode: trafficTypes.indexOf(trafficType),
    url: link.url,
    slug: link.slug,
    ua: userAgent,
    ip,
    referer,
    country,
    region: `${getFlag(country)} ${[cf?.region, countryName].filter(Boolean).join(',')}`,
    city: `${getFlag(country)} ${[cf?.city, countryName].filter(Boolean).join(',')}`,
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
      trafficType,
      country: country || '',
      region: typeof cf?.region === 'string' ? cf.region : '',
      city: typeof cf?.city === 'string' ? cf.city : '',
      device: uaInfo?.device?.type || uaInfo?.device?.model || '',
      browser: uaInfo?.browser?.name || '',
      os: uaInfo?.os?.name || '',
      referer: referer || '',
    },
  }
}

export function writeAccessLog(event: H3Event, accessLogs: AccessLogFields): void {
  const cloudflare = getCloudflareContext(event)
  const link = event.context.link || ({} as { id?: string })

  if (process.env.NODE_ENV === 'production') {
    const analytics = cloudflare?.env.ANALYTICS
    if (!analytics) return

    analytics.writeDataPoint({
      indexes: [link.id || ''], // only one index
      blobs: blobFields.map((field) => accessLogs[field] || ''),
      doubles: [
        ...doubleFields.map((field) => accessLogs[field] || 0),
        accessLogs.trafficCode ?? 0,
      ],
    })
    return
  }

  console.log('access logs:', accessLogs)
}
