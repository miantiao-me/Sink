import type { StatsDimension, StatsFilters } from '../api/types'
import { formatDimensionName } from '../formatters'
import { t, type AppMessageKey } from '../i18n'

export const ALL_DIMENSIONS: readonly StatsDimension[] = [
  'country',
  'referer',
  'device',
  'deviceType',
  'browser',
  'browserType',
  'os',
  'city',
  'region',
  'utm_source',
  'utm_campaign',
  'language',
  'timezone',
  'domain',
]

export type DimensionView = 'list' | 'bar' | 'ring'

export function defaultDimensionView(dimension: StatsDimension): DimensionView {
  switch (dimension) {
    case 'deviceType':
    case 'browserType':
      return 'ring'
    case 'os':
    case 'browser':
    case 'device':
      return 'bar'
    default:
      return 'list'
  }
}

export const DIMENSION_LABEL_KEYS: Record<StatsDimension, AppMessageKey> = {
  slug: 'analytics.dim.slug',
  country: 'analytics.dim.country',
  region: 'analytics.dim.region',
  city: 'analytics.dim.city',
  referer: 'analytics.dim.referer',
  utm_source: 'analytics.dim.utm_source',
  utm_campaign: 'analytics.dim.utm_campaign',
  device: 'analytics.dim.device',
  deviceType: 'analytics.dim.deviceType',
  browser: 'analytics.dim.browser',
  browserType: 'analytics.dim.browserType',
  os: 'analytics.dim.os',
  language: 'analytics.dim.language',
  timezone: 'analytics.dim.timezone',
  domain: 'analytics.dim.domain',
}

/** Sink & Slite only filter empty strings on UTM columns (untagged visits). */
export function canFilterDimensionValue(dim: StatsDimension, rawName: string): boolean {
  if (rawName.length > 0) return true
  return dim === 'utm_source' || dim === 'utm_campaign'
}

export interface FilterChipItem {
  key: keyof StatsFilters
  label: string
}

export function buildFilterChips(filters: StatsFilters): FilterChipItem[] {
  const chips: FilterChipItem[] = []
  if (filters.slug) {
    chips.push({ key: 'slug', label: `/${filters.slug}` })
  }
  for (const dim of ALL_DIMENSIONS) {
    const val = filters[dim]
    if (val !== undefined) {
      chips.push({
        key: dim,
        label: `${t(DIMENSION_LABEL_KEYS[dim])}: ${formatDimensionName(val, dim)}`,
      })
    }
  }
  return chips
}
