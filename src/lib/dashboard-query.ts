import { destr } from 'destr'

import { exclusionKeys, trafficOptions, UtmValueSchema } from '#shared/schemas/analytics'
import { ANALYSIS_DATE_PRESETS, type AnalysisDatePreset } from '#shared/utils/analytics-range'
import { normalizeDomain } from '#shared/utils/domain'

export { ANALYSIS_DATE_PRESETS }

export type DashboardQueryValue = string | null | (string | null)[] | undefined
export type DashboardQuery = Record<string, DashboardQueryValue>
export type DashboardQueryOutput = Record<string, string | string[]>

export const REALTIME_WINDOWS = [
  'today',
  'last-5m',
  'last-10m',
  'last-30m',
  'last-1h',
  'last-6h',
  'last-12h',
  'last-24h',
] as const

export const LINK_SORTS = ['newest', 'oldest', 'az', 'za'] as const
export const LINK_STATUSES = ['active', 'expired'] as const
export const ANALYSIS_VIEWS = ['trend', 'heatmap'] as const
export const HEATMAP_METRICS = ['visits', 'visitors'] as const

export type { AnalysisDatePreset } from '#shared/utils/analytics-range'
export type RealtimeWindow = (typeof REALTIME_WINDOWS)[number]
export type DashboardLinkSort = (typeof LINK_SORTS)[number]
export type DashboardLinkStatusQuery = (typeof LINK_STATUSES)[number]
export type AnalysisView = (typeof ANALYSIS_VIEWS)[number]
export type HeatmapMetric = (typeof HEATMAP_METRICS)[number]

export const ANALYSIS_DIMENSION_KEYS = [
  ...Object.values(exclusionKeys),
  'trafficType',
  'country',
  'region',
  'city',
  'referer',
  'utm_source',
  'utm_campaign',
  'language',
  'timezone',
  'device',
  'deviceType',
  'os',
  'browser',
  'browserType',
] as const

const detailDimensions = ANALYSIS_DIMENSION_KEYS.filter(
  (key) => key !== 'excludeSlug' && key !== 'excludeDomain',
)

export type AnalysisDimensionKey = (typeof ANALYSIS_DIMENSION_KEYS)[number]
export type AnalysisDimensions = Partial<Record<AnalysisDimensionKey, string>>

export function isUtmDimension(key: string): boolean {
  return (
    key === 'excludeUtmSource' ||
    key === 'excludeUtmCampaign' ||
    key === 'utm_source' ||
    key === 'utm_campaign'
  )
}

export interface AnalysisQueryState {
  datePreset: AnalysisDatePreset | null
  dateRange?: [number, number]
  slugs: string[]
  domain?: string
  dimensions?: AnalysisDimensions
  view: AnalysisView
  metric: HeatmapMetric
}

export interface RealtimeQueryState {
  dimensions?: AnalysisDimensions
  window: RealtimeWindow
  slugs: string[]
  domain?: string
}

export interface LinksQueryState {
  status: DashboardLinkStatusQuery
  sort: DashboardLinkSort
  tag?: string
  domain?: string
  owner?: string
}

export interface DashboardSlugFilters {
  slug?: string
  domain?: string
}

const DEFAULT_ANALYSIS_PRESET: AnalysisDatePreset = 'last-7d'
const DEFAULT_REALTIME_WINDOW: RealtimeWindow = 'last-1h'
const DEFAULT_LINK_STATUS: DashboardLinkStatusQuery = 'active'
const DEFAULT_LINK_SORT: DashboardLinkSort = 'newest'
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i

function firstQueryValue(value: DashboardQueryValue): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' && candidate ? candidate : undefined
}

function queryValues(value: DashboardQueryValue): string[] {
  const values = Array.isArray(value) ? value : [value]
  return values.filter((item): item is string => typeof item === 'string')
}

function comparableQueryValues(value: DashboardQueryValue): string[] {
  const values = Array.isArray(value) ? value : [value]
  return values
    .filter((item): item is string | null => item !== undefined)
    .map((item) => (item === null ? 'null:' : `string:${item}`))
}

function enumValue<const T extends readonly string[]>(
  value: DashboardQueryValue,
  values: T,
): T[number] | undefined {
  const candidate = firstQueryValue(value)
  return candidate && values.includes(candidate) ? (candidate as T[number]) : undefined
}

function unixTimestamp(value: DashboardQueryValue): number | undefined {
  const candidate = firstQueryValue(value)
  if (!candidate || !/^\d+$/.test(candidate)) return undefined

  const timestamp = Number(candidate)
  return Number.isSafeInteger(timestamp) ? timestamp : undefined
}

function normalizeSlugs(values: string[]): string[] {
  return [
    ...new Set(
      values
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter((value) => SLUG_PATTERN.test(value)),
    ),
  ].sort((a, b) => a.localeCompare(b))
}

function parseSlugFilters(value: DashboardQueryValue): string[] {
  // Older dashboard URLs used TanStack Router's JSON array serialization.
  const legacy = typeof value === 'string' && value.startsWith('[') ? destr<unknown>(value) : null
  return normalizeSlugs(
    Array.isArray(legacy) ? legacy.filter((slug) => typeof slug === 'string') : queryValues(value),
  )
}

function parseDashboardDomain(value: DashboardQueryValue): string | undefined {
  const candidate = firstQueryValue(value)
  return candidate ? normalizeDomain(candidate) : undefined
}

function parseDimensions(query: DashboardQuery, allowSlugs = true) {
  const dimensions: AnalysisDimensions = {}
  for (const key of allowSlugs ? ANALYSIS_DIMENSION_KEYS : detailDimensions) {
    if (key === 'trafficType') {
      const traffic = enumValue(query[key], trafficOptions)
      if (traffic && traffic !== 'regular') dimensions[key] = traffic
      continue
    }
    if (isUtmDimension(key)) {
      const value = UtmValueSchema.safeParse(queryValues(query[key])[0])
      if (value.success) dimensions[key] = value.data
      continue
    }
    const val = firstQueryValue(query[key])?.trim()
    if (val && val.length <= 2048) dimensions[key] = val
  }

  return Object.keys(dimensions).length ? { dimensions } : {}
}
export function parseAnalysisQuery(query: DashboardQuery, allowSlugs = true): AnalysisQueryState {
  const from = unixTimestamp(query.from)
  const to = unixTimestamp(query.to)
  const customRange =
    from !== undefined && to !== undefined && from <= to
      ? ([from, to] as [number, number])
      : undefined
  const datePreset = customRange
    ? null
    : (enumValue(query.range, ANALYSIS_DATE_PRESETS) ?? DEFAULT_ANALYSIS_PRESET)
  const routeSlugs = parseSlugFilters(query.slugs)
  const domain = allowSlugs ? parseDashboardDomain(query.domain) : undefined
  return {
    datePreset,
    dateRange: customRange,
    slugs: allowSlugs ? routeSlugs : [],
    ...(domain ? { domain } : {}),
    ...parseDimensions(query, allowSlugs),
    view: enumValue(query.view, ANALYSIS_VIEWS) ?? 'trend',
    metric: enumValue(query.metric, HEATMAP_METRICS) ?? 'visits',
  }
}

export function serializeAnalysisQuery(
  state: AnalysisQueryState,
  options: { slug?: string; allowSlugs?: boolean } = {},
): DashboardQueryOutput {
  const query: DashboardQueryOutput = {}
  if (options.slug) query.slug = options.slug

  if (state.datePreset) {
    if (state.datePreset !== DEFAULT_ANALYSIS_PRESET) query.range = state.datePreset
  } else if (state.dateRange) {
    query.from = String(state.dateRange[0])
    query.to = String(state.dateRange[1])
  }

  if (options.allowSlugs !== false && state.slugs.length) query.slugs = normalizeSlugs(state.slugs)
  if (options.allowSlugs !== false && state.domain) {
    const normalizedDomain = normalizeDomain(state.domain)
    if (normalizedDomain) query.domain = normalizedDomain
  }
  for (const key of options.allowSlugs === false ? detailDimensions : ANALYSIS_DIMENSION_KEYS) {
    const value = state.dimensions?.[key]
    if (value !== undefined) query[key] = value
  }
  if (state.view !== 'trend') query.view = state.view
  if (state.view === 'heatmap' && state.metric !== 'visits') query.metric = state.metric
  return query
}

export function parseRealtimeQuery(query: DashboardQuery): RealtimeQueryState {
  const routeSlugs = parseSlugFilters(query.slugs)
  const domain = parseDashboardDomain(query.domain)
  return {
    ...parseDimensions(query),
    window: enumValue(query.window, REALTIME_WINDOWS) ?? DEFAULT_REALTIME_WINDOW,
    slugs: routeSlugs,
    ...(domain ? { domain } : {}),
  }
}

export function serializeRealtimeQuery(state: RealtimeQueryState): DashboardQueryOutput {
  const query: DashboardQueryOutput = {}
  for (const key of ANALYSIS_DIMENSION_KEYS) {
    const value = state.dimensions?.[key]
    if (value !== undefined) query[key] = value
  }
  if (state.window !== DEFAULT_REALTIME_WINDOW) query.window = state.window
  if (state.slugs.length) query.slugs = normalizeSlugs(state.slugs)
  if (state.domain) {
    const normalizedDomain = normalizeDomain(state.domain)
    if (normalizedDomain) query.domain = normalizedDomain
  }
  return query
}

export function parseLinksQuery(query: DashboardQuery): LinksQueryState {
  const tag = firstQueryValue(query.tag)?.trim().toLowerCase()
  const domain = parseDashboardDomain(query.domain)
  const owner = firstQueryValue(query.owner)?.trim().toLowerCase()
  return {
    status: enumValue(query.status, LINK_STATUSES) ?? DEFAULT_LINK_STATUS,
    sort: enumValue(query.sort, LINK_SORTS) ?? DEFAULT_LINK_SORT,
    tag: tag && tag.length <= 32 ? tag : undefined,
    ...(domain ? { domain } : {}),
    ...(owner && owner.length <= 320 ? { owner } : {}),
  }
}

export function serializeLinksQuery(state: LinksQueryState): DashboardQueryOutput {
  const query: DashboardQueryOutput = {}
  if (state.status !== DEFAULT_LINK_STATUS) query.status = state.status
  if (state.sort !== DEFAULT_LINK_SORT) query.sort = state.sort
  if (state.tag) query.tag = state.tag
  if (state.domain) {
    const normalizedDomain = normalizeDomain(state.domain)
    if (normalizedDomain) query.domain = normalizedDomain
  }
  if (state.owner) query.owner = state.owner
  return query
}

export function parseDashboardSlug(value: DashboardQueryValue): string | undefined {
  const slug = firstQueryValue(value)?.trim()
  return slug && SLUG_PATTERN.test(slug) ? slug : undefined
}

export function isAnalysisDatePreset(value: unknown): value is AnalysisDatePreset {
  return typeof value === 'string' && ANALYSIS_DATE_PRESETS.includes(value as AnalysisDatePreset)
}

export function isRealtimeWindow(value: unknown): value is RealtimeWindow {
  return typeof value === 'string' && REALTIME_WINDOWS.includes(value as RealtimeWindow)
}

export function isSameDashboardQuery(
  query: DashboardQuery,
  expected: DashboardQueryOutput,
): boolean {
  const actualEntries = Object.entries(query)
    .flatMap(([key, value]) => comparableQueryValues(value).map((item) => [key, item] as const))
    .sort(
      ([aKey, aValue], [bKey, bValue]) => aKey.localeCompare(bKey) || aValue.localeCompare(bValue),
    )
  const expectedEntries = Object.entries(expected)
    .flatMap(([key, value]) =>
      (Array.isArray(value) ? value : [value]).map((item) => [key, `string:${item}`] as const),
    )
    .sort(
      ([aKey, aValue], [bKey, bValue]) => aKey.localeCompare(bKey) || aValue.localeCompare(bValue),
    )
  return JSON.stringify(actualEntries) === JSON.stringify(expectedEntries)
}
