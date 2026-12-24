export function formatNumber(number: number, locale?: string): string {
  if (!number || typeof Intl === 'undefined') return String(number)

  return new Intl.NumberFormat(locale).format(number)
}

export function formatPercent(percent: number, locale: string): string {
  const formatter = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  return percent > 0 && percent < 0.1
    ? `<${formatter.format(0.001)}`
    : formatter.format(percent / 100)
}

export function formatCompactCount(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  )
}
