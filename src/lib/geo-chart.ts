import { getFlag } from '#shared/utils/flag'
import { getLanguageName, getRegionName } from '@/lib/intl'

export const CHART_SCALE_COLORS = [
  'var(--chart-scale-01)',
  'var(--chart-scale-02)',
  'var(--chart-scale-03)',
  'var(--chart-scale-04)',
  'var(--chart-scale-05)',
] as const

interface GeoFeatureLike {
  id?: string | number
  properties?: Record<string, unknown> | null
}

export function resolveCountryCode(feature: GeoFeatureLike): string {
  const props = feature.properties as { ISO_A2?: string } | undefined
  if (props?.ISO_A2) return props.ISO_A2.toUpperCase()
  if (typeof feature.id === 'string') return feature.id.toUpperCase()
  return ''
}

export function getScaledFeatureColor(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) return 'var(--muted)'
  // A cube-root scale separates long-tail traffic while reserving gray for zero.
  const intensity = 22 + 78 * Math.cbrt(Math.min(count / maxCount, 1))
  return `color-mix(in oklab, var(--chart-1) ${intensity}%, var(--chart-scale-mix))`
}

export function formatCountryFeatureName(feature: GeoFeatureLike, locale: string): string {
  const code = resolveCountryCode(feature)
  if (!code) {
    const name = feature.properties?.name
    return typeof name === 'string' ? name : ''
  }
  return `${getFlag(code)} ${getRegionName(code, locale)}`.trim()
}

export function formatMetricLabel(
  name: string,
  type: string,
  locale: string,
  emptyLabel: string,
): string {
  if (!name) return emptyLabel
  if (type === 'country') return `${getFlag(name)} ${getRegionName(name, locale)}`.trim()
  if (type === 'language') return getLanguageName(name, locale)
  return name
}

export function getFaviconUrl(host?: string): string {
  return host ? `https://favicon.domain.pizza/${host}?large=true` : '/icon.png'
}
