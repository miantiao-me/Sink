import { useCallback, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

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
import { useAnalysisMetrics } from '@/hooks/use-analysis-queries'
import { useWorldGeoJson } from '@/hooks/use-world-geojson'
import {
  CHART_SCALE_COLORS,
  formatCountryFeatureName,
  getScaledFeatureColor,
  resolveCountryCode,
} from '@/lib/geo-chart'
import { getRegionName } from '@/lib/intl'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

export function AnalysisLocations({ linkId, className }: { linkId?: string; className?: string }) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const summaryId = `locations-summary-${useId()}`

  const geoQuery = useWorldGeoJson()
  const metricsQuery = useAnalysisMetrics('country', dateRange, filters, { linkId })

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
    (feature: ChoroplethFeature) =>
      getScaledFeatureColor(countByCode.get(resolveCountryCode(feature)) ?? 0, maxCount),
    [countByCode, maxCount],
  )

  const getFeatureName = useCallback(
    (feature: ChoroplethFeature) => formatCountryFeatureName(feature, i18n.language),
    [i18n.language],
  )

  const getFeatureValue = useCallback(
    (feature: ChoroplethFeature) => countByCode.get(resolveCountryCode(feature)) ?? 0,
    [countByCode],
  )

  const formatValue = useCallback(
    (value: number) => formatNumber(value, i18n.language),
    [i18n.language],
  )

  const showSkeleton =
    (metricsQuery.isPending && !metricsQuery.isPlaceholderData) || geoQuery.isPending
  const hasError = geoQuery.isError || metricsQuery.isError

  const handleRetry = () => {
    if (geoQuery.isError) void geoQuery.refetch()
    if (metricsQuery.isError) void metricsQuery.refetch()
  }

  return (
    <Card className={cn('flex flex-col lg:h-[500px]', className)}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>
          <h2>{t('dashboard.locations')}</h2>
        </CardTitle>
        {areaData.length > 0 ? (
          <div className="flex items-center gap-1.5 text-[11px] text-chart-label">
            <span className="font-mono tabular-nums">0</span>
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {CHART_SCALE_COLORS.map((color) => (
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
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-destructive"
            role="alert"
          >
            <span>{t('dashboard.stats_error')}</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="text-destructive"
              onClick={handleRetry}
            >
              {t('common.try_again')}
            </Button>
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
