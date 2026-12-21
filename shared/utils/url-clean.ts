/**
 * Removes common tracking query parameters (UTM, ad click IDs, social share
 * trackers) while preserving functional parameters and hash fragments.
 */

const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'yclid',
  'twclid',
  'ttclid',
  'li_fat_id',
  'mc_cid',
  'mc_eid',
  'igshid',
  'igsh',
  'si',
  'spm',
  'scm',
  'from',
  'ref_src',
  'ref_url',
  'mkt_tok',
  '_hsenc',
  '_hsmi',
  'oly_anon_id',
  'oly_enc_id',
  'vero_id',
  'rb_clickid',
])

const TRACKING_PARAM_PREFIXES = ['utm_', 'hsa_', 'pk_', 'mtm_', 'matomo_', 'ga_'] as const

export function isTrackingQueryParam(key: string): boolean {
  const normalized = key.trim().toLowerCase()
  if (TRACKING_PARAM_EXACT.has(normalized)) return true
  return TRACKING_PARAM_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

export interface CleanUrlResult {
  cleanedUrl: string
  removedCount: number
}

export function cleanTrackingParams(rawUrl: string): CleanUrlResult {
  try {
    const parsed = new URL(rawUrl)
    const keys = [...parsed.searchParams.keys()]
    let removedCount = 0
    for (const key of keys) {
      if (isTrackingQueryParam(key)) {
        parsed.searchParams.delete(key)
        removedCount += 1
      }
    }
    return {
      cleanedUrl: removedCount > 0 ? parsed.toString() : rawUrl,
      removedCount,
    }
  } catch {
    return { cleanedUrl: rawUrl, removedCount: 0 }
  }
}
