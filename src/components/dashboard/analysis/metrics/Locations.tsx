import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useCallback, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import type { ChoroplethFeature } from '@/components/charts/choropleth'
import {
  ChoroplethChart,
  ChoroplethFeatureComponent,
  ChoroplethGraticule,
  ChoroplethTooltip,
} from '@/components/charts/choropleth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useWorldGeoJson } from '@/hooks/use-world-geojson'
import { apiFetch } from '@/lib/api'
import { getRegionName } from '@/lib/intl'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

interface RawMetricData {
  name: string
  count: number
}

const SCALE_COLORS = [
  'var(--chart-scale-01)',
  'var(--chart-scale-02)',
  'var(--chart-scale-03)',
  'var(--chart-scale-04)',
  'var(--chart-scale-05)',
] as const

function resolveCountryCode(feature: ChoroplethFeature): string {
  const props = feature.properties as { ISO_A2?: string } | undefined
  if (props?.ISO_A2) return props.ISO_A2.toUpperCase()
  if (typeof feature.id === 'string') return feature.id.toUpperCase()
  return ''
}

export function AnalysisLocations({ linkId, className }: { linkId?: string; className?: string }) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const summaryId = `locations-summary-${useId()}`

  const geoQuery = useWorldGeoJson()
  // Share exact queryKey with MetricCard(type="country") to avoid duplicate API requests.
  const metricsQuery = useQuery({
    queryKey: [
      'stats-metrics',
      'country',
      linkId ?? null,
      dateRange.startAt,
      dateRange.endAt,
      filters,
    ],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: RawMetricData[] }>('/api/stats/metrics', {
        signal,
        query: {
          ...filters,
          type: 'country',
          ...(linkId ? { id: linkId } : {}),
          startAt: dateRange.startAt,
          endAt: dateRange.endAt,
        },
      })
      return Array.isArray(result.data) ? result.data : []
    },
  })

  const areaData = useMemo(
    () =>
      (metricsQuery.data ?? []).map((item) => ({
        code: item.name.toUpperCase(),
        count: Number(item.count),
      })),
    [metricsQuery.data],
  )

  const { countByCode, maxCount, totalVisits, topAreas } = useMemo(() => {
    const map = new Map<string, number>()
    let max = 0
    let total = 0
    for (const item of areaData) {
      map.set(item.code, item.count)
      if (item.count > max) max = item.count
      total += item.count
    }
    const top = [...areaData].sort((a, b) => b.count - a.count).slice(0, 5)
    return { countByCode: map, maxCount: max, totalVisits: total, topAreas: top }
  }, [areaData])

  const locationsSummary = t('dashboard.analysis.locations_summary', {
    totalVisits: formatNumber(totalVisits, i18n.language),
    countryCount: areaData.length,
  })

  const getFeatureColor = useCallback(
    (feature: ChoroplethFeature) => {
      const code = resolveCountryCode(feature)
      const count = countByCode.get(code) ?? 0
      if (count <= 0 || maxCount <= 0) return 'var(--muted)'
      const bucket = Math.min(
        SCALE_COLORS.length - 1,
        Math.floor((count / maxCount) * SCALE_COLORS.length),
      )
      return SCALE_COLORS[bucket] ?? 'var(--chart-1)'
    },
    [countByCode, maxCount],
  )

  const getFeatureName = useCallback(
    (feature: ChoroplethFeature) => {
      const code = resolveCountryCode(feature)
      if (!code) return feature.properties?.name ?? ''
      return `${getFlag(code)} ${getRegionName(code, i18n.language)}`.trim()
    },
    [i18n.language],
  )

  const getFeatureValue = useCallback(
    (feature: ChoroplethFeature) => {
      const code = resolveCountryCode(feature)
      return countByCode.get(code) ?? 0
    },
    [countByCode],
  )

  const formatValue = useCallback(
    (value: number) => formatNumber(value, i18n.language),
    [i18n.language],
  )

  const showSkeleton =
    (metricsQuery.isPending && !metricsQuery.isPlaceholderData) || geoQuery.isPending
  const hasError = geoQuery.isError || metricsQuery.isError

  return (
    <Card className={cn('flex flex-col lg:h-[500px]', className)}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>
          <h2>{t('dashboard.locations')}</h2>
        </CardTitle>
        {areaData.length > 0 ? (
          <div className="flex items-center gap-1.5 text-[11px] text-chart-label">
            <span>0</span>
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {SCALE_COLORS.map((color) => (
                <span
                  key={color}
                  className="size-2.5 rounded-[2px]"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <span className="font-mono tabular-nums">{formatValue(maxCount)}</span>
          </div>
        ) : null}
      </CardHeader>
      <CardContent
        className="relative min-h-64 flex-1 overflow-hidden"
        aria-busy={metricsQuery.isFetching || geoQuery.isPending}
      >
        {hasError ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-sm text-destructive"
            role="alert"
          >
            {geoQuery.isError ? (
              <div className="flex flex-col items-center gap-2">
                <span>{t('dashboard.realtime.stats_error')}</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="text-destructive"
                  aria-label={`${t('common.try_again')}: ${t('dashboard.locations')}`}
                  onClick={() => {
                    void geoQuery.refetch()
                  }}
                >
                  {t('common.try_again')}
                </Button>
              </div>
            ) : null}
            {metricsQuery.isError ? (
              <div className="flex flex-col items-center gap-2">
                <span>{t('dashboard.realtime.stats_error')}</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="text-destructive"
                  aria-label={`${t('common.try_again')}: ${t('dashboard.metrics.country')}`}
                  onClick={() => {
                    void metricsQuery.refetch()
                  }}
                >
                  {t('common.try_again')}
                </Button>
              </div>
            ) : null}
          </div>
        ) : showSkeleton ? (
          <output aria-busy="true" className="absolute inset-0 block overflow-hidden">
            <span className="sr-only">{t('dashboard.loading')}</span>
            <Skeleton aria-hidden="true" className="size-full rounded-none" />
          </output>
        ) : !areaData.length ? (
          <output className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            {t('dashboard.no_data')}
          </output>
        ) : geoQuery.data ? (
          <div
            className="absolute inset-0 flex items-center justify-center"
            aria-label={locationsSummary}
            aria-describedby={summaryId}
          >
            <ChoroplethChart
              data={geoQuery.data}
              aspectRatio="16 / 9"
              zoomEnabled
              clickToZoom
              className="h-full w-full"
            >
              <ChoroplethGraticule />
              <ChoroplethFeatureComponent
                getFeatureColor={getFeatureColor}
                stroke="var(--background)"
                strokeWidth={0.5}
              />
              <ChoroplethTooltip
                getFeatureName={getFeatureName}
                getFeatureValue={getFeatureValue}
                formatValue={formatValue}
                valueLabel={t('dashboard.visits')}
              />
            </ChoroplethChart>
          </div>
        ) : null}

        {areaData.length > 0 ? (
          <div id={summaryId} className="sr-only">
            <p>{locationsSummary}</p>
            <ul>
              {topAreas.map((area) => (
                <li key={area.code}>
                  {getRegionName(area.code, i18n.language)}:{' '}
                  {formatNumber(area.count, i18n.language)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
