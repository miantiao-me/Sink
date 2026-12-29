import { z } from 'zod'

export const UTM_MAX_LENGTH = 128
export const UtmValueSchema = z
  .string()
  .max(UTM_MAX_LENGTH)
  .regex(/^\P{Cc}*$/u)

export const exclusionKeys = {
  country: 'excludeCountry',
  region: 'excludeRegion',
  city: 'excludeCity',
  language: 'excludeLanguage',
  timezone: 'excludeTimezone',
  device: 'excludeDevice',
  browserType: 'excludeBrowserType',
  slug: 'excludeSlug',
  domain: 'excludeDomain',
  os: 'excludeOs',
  browser: 'excludeBrowser',
  deviceType: 'excludeDeviceType',
  referer: 'excludeReferer',
  utm_source: 'excludeUtmSource',
  utm_campaign: 'excludeUtmCampaign',
} as const
export type MetricField = keyof typeof exclusionKeys
export const trafficOptions = ['regular', 'all', 'bot', 'preview'] as const
