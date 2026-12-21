import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AnalysisView, HeatmapMetric } from '@/lib/dashboard-query'
import { getLanguageName, getRegionName } from '@/lib/intl'
import {
  ANALYSIS_DIMENSION_FILTER_KEYS,
  type AnalysisDimensionFilterKey,
  useAnalysisStore,
} from '@/stores/useAnalysisStore'
import type { Link } from '@/types'

import { AnalysisChartBody } from './ChartBody'
import { AnalysisCounters } from './Counters'
import { AnalysisHeatmap } from './Heatmap'
import { AnalysisMetricsSection } from './metrics/MetricsSection'

function formatFilterValue(
  key: AnalysisDimensionFilterKey,
  value: string,
  locale: string,
  emptyLabel: string,
): string {
  if (!value) return emptyLabel
  if (key === 'country') return `${getFlag(value)} ${getRegionName(value, locale)}`.trim()
  if (key === 'language') return getLanguageName(value, locale)
  return value
}

export function AnalysisPanel({ link = null }: { link?: Link | null }) {
  const { t, i18n } = useTranslation()
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)
  const setViewMode = useAnalysisStore((state) => state.setViewMode)
  const setHeatmapMetric = useAnalysisStore((state) => state.setHeatmapMetric)
  const clearDimensionFilter = useAnalysisStore((state) => state.clearDimensionFilter)
  const clearAllDimensionFilters = useAnalysisStore((state) => state.clearAllDimensionFilters)

  const activeDimensions = ANALYSIS_DIMENSION_FILTER_KEYS.filter(
    (field) => filters[field] !== undefined,
  )
  const linkId = link?.id

  return (
    <div className="space-y-6">
      {link ? (
        <h2 className="text-xl/10 font-bold">{t('dashboard.stats', { slug: link.slug })}</h2>
      ) : null}

      {activeDimensions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {activeDimensions.map((field) => {
            const displayValue = formatFilterValue(
              field,
              filters[field] ?? '',
              i18n.language,
              t('dashboard.none'),
            )
            return (
              <Badge key={field} variant="secondary" className="gap-1.5 pr-1">
                <span className="max-w-56 truncate">
                  {t(`dashboard.metrics.${field}`)}: {displayValue}
                </span>
                <button
                  type="button"
                  aria-label={`${t('dashboard.clear_selection')} ${t(`dashboard.metrics.${field}`)}`}
                  onClick={() => clearDimensionFilter(field)}
                  className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </Badge>
            )
          })}
          {activeDimensions.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearAllDimensionFilters}
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              {t('dashboard.clear_selection')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <AnalysisCounters linkId={linkId} />

      <Tabs
        value={viewMode}
        onValueChange={(next) => {
          if (next === 'trend' || next === 'heatmap') setViewMode(next as AnalysisView)
        }}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="trend">{t('dashboard.trend')}</TabsTrigger>
            <TabsTrigger value="heatmap">{t('dashboard.weekly_trend')}</TabsTrigger>
          </TabsList>

          {viewMode === 'heatmap' ? (
            <Select
              value={heatmapMetric}
              onValueChange={(next) => {
                if (next === 'visits' || next === 'visitors')
                  setHeatmapMetric(next as HeatmapMetric)
              }}
            >
              <SelectTrigger
                className="w-[120px]"
                aria-label={`${t('dashboard.weekly_trend')}: ${t('dashboard.visits')} / ${t('dashboard.visitors')}`}
              >
                <SelectValue>
                  <span>
                    {t(heatmapMetric === 'visits' ? 'dashboard.visits' : 'dashboard.visitors')}
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="visits">{t('dashboard.visits')}</SelectItem>
                <SelectItem value="visitors">{t('dashboard.visitors')}</SelectItem>
              </SelectContent>
            </Select>
          ) : null}
        </div>

        <TabsContent value="trend">
          {viewMode === 'trend' ? (
            <Card>
              <CardContent>
                <AnalysisChartBody linkId={linkId} />
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="heatmap">
          {viewMode === 'heatmap' ? (
            <AnalysisHeatmap linkId={linkId} metric={heatmapMetric} />
          ) : null}
        </TabsContent>
      </Tabs>

      <AnalysisMetricsSection linkId={linkId} />
    </div>
  )
}
