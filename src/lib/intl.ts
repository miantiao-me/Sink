let cachedCountryCodes: string[] | null = null
const displayNamesCache = new Map<string, Intl.DisplayNames>()

function getCachedDisplayNames(locale: string, type: 'region' | 'language'): Intl.DisplayNames {
  const key = `${type}:${locale}`
  let instance = displayNamesCache.get(key)
  if (!instance) {
    instance = new Intl.DisplayNames([locale], { type })
    displayNamesCache.set(key, instance)
  }
  return instance
}

export function getCountryCodes(): string[] {
  if (cachedCountryCodes) return cachedCountryCodes

  const regionNames = getCachedDisplayNames('en', 'region')
  const result: string[] = []

  for (let i = 65; i <= 90; i++) {
    for (let j = 65; j <= 90; j++) {
      const code = String.fromCharCode(i) + String.fromCharCode(j)
      if (regionNames.of(code) !== code) result.push(code)
    }
  }

  cachedCountryCodes = result
  return result
}

function getDisplayName(code: string, locale: string, type: 'region' | 'language'): string {
  if (!code || typeof Intl === 'undefined') return code

  try {
    return getCachedDisplayNames(locale, type).of(code) ?? code
  } catch {
    return code
  }
}

export function getRegionName(code: string, locale: string): string {
  return getDisplayName(code, locale, 'region')
}

export function getLanguageName(code: string, locale: string): string {
  return getDisplayName(code, locale, 'language')
}
