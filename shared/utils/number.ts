import { getFormatLocale } from '../config/locales'

const formatOptions = {
  decimal: {},
  percent: { style: 'percent', maximumFractionDigits: 1 },
  compact: { notation: 'compact', maximumFractionDigits: 1 },
} satisfies Record<string, Intl.NumberFormatOptions>

type NumberStyle = keyof typeof formatOptions
const numberFormatters = new Map<
  string | undefined,
  Partial<Record<NumberStyle, Intl.NumberFormat>>
>()

function getNumberFormatter(locale: string | undefined, style: NumberStyle) {
  let formatters = numberFormatters.get(locale)
  if (!formatters) {
    formatters = {}
    numberFormatters.set(locale, formatters)
  }
  return (formatters[style] ??= new Intl.NumberFormat(
    getFormatLocale(locale),
    formatOptions[style],
  ))
}

export function formatNumber(number: number, locale?: string): string {
  if (!number || typeof Intl === 'undefined') return String(number)

  return getNumberFormatter(locale, 'decimal').format(number)
}

export function formatPercent(percent: number, locale: string): string {
  const formatter = getNumberFormatter(locale, 'percent')
  return percent > 0 && percent < 0.1
    ? `<${formatter.format(0.001)}`
    : formatter.format(percent / 100)
}

export function formatCompactCount(value: number, locale: string) {
  return getNumberFormatter(locale, 'compact').format(value)
}
