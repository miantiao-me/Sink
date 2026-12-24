export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
] as const

export type UtmParamKey = (typeof UTM_KEYS)[number]
export type UtmParams = Record<UtmParamKey, string>

export function extractUtmParams(rawUrl: string): UtmParams {
  const empty: UtmParams = {
    utm_source: '',
    utm_medium: '',
    utm_campaign: '',
    utm_term: '',
    utm_content: '',
  }
  try {
    const parsed = new URL(rawUrl.trim())
    for (const key of UTM_KEYS) {
      empty[key] = parsed.searchParams.get(key) ?? ''
    }
    return empty
  } catch {
    return empty
  }
}

export function applyUtmParam(rawUrl: string, key: UtmParamKey, value: string): string {
  try {
    const parsed = new URL(rawUrl.trim())
    const trimmed = value.trim()
    if (trimmed) parsed.searchParams.set(key, trimmed)
    else parsed.searchParams.delete(key)
    return parsed.toString()
  } catch {
    return rawUrl
  }
}

export { cleanTrackingParams as stripTrackingParams } from '../../../../shared/utils/url-clean'
