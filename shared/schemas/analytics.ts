import { z } from 'zod'

export const UTM_MAX_LENGTH = 128
export const UtmValueSchema = z
  .string()
  .max(UTM_MAX_LENGTH)
  .regex(/^\P{Cc}*$/u)

export const exclusionKeys = {
  country: 'excludeCountry',
  os: 'excludeOs',
  browser: 'excludeBrowser',
  deviceType: 'excludeDeviceType',
  referer: 'excludeReferer',
  utm_source: 'excludeUtmSource',
  utm_campaign: 'excludeUtmCampaign',
} as const
export const trafficOptions = ['regular', 'all', 'bot', 'preview'] as const
