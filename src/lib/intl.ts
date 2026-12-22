export function getCountryCodes(): string[] {
  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
  const result: string[] = []

  for (let i = 65; i <= 90; i++) {
    for (let j = 65; j <= 90; j++) {
      const code = String.fromCharCode(i) + String.fromCharCode(j)
      if (regionNames.of(code) !== code) result.push(code)
    }
  }

  return result
}

function getDisplayName(code: string, locale: string, type: 'region' | 'language'): string {
  if (!code || typeof Intl === 'undefined') return code

  try {
    const displayNames = new Intl.DisplayNames([locale], { type })
    return displayNames.of(code) ?? code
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
