import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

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
import { ANALYSIS_DIMENSION_KEYS } from '@/lib/dashboard-query'
import { formatMetricLabel } from '@/lib/geo-chart'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { Link } from '@/types'

import { AnalysisChartBody } from './ChartBody'
import { AnalysisCounters } from './Counters'
import { AnalysisHeatmap } from './Heatmap'
import { AnalysisMetricsSection } from './metrics/MetricsSection'

export function AnalysisPanel({ link = null }: { link?: Link | null }) {
  const { t, i18n } = useTranslation()
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)
  const setViewMode = useAnalysisStore((state) => state.setViewMode)
  const setHeatmapMetric = useAnalysisStore((state) => state.setHeatmapMetric)
  const updateFilter = useAnalysisStore((state) => state.updateFilter)
  const clearAllDimensionFilters = useAnalysisStore((state) => state.clearAllDimensionFilters)

  const activeDimensions = ANALYSIS_DIMENSION_KEYS.filter((field) => filters[field] !== undefined)
  const linkId = link?.id

  return (
    <div className="space-y-6">
      {link ? (
        <h2 className="text-xl/10 font-bold">{t('dashboard.stats', { slug: link.slug })}</h2>
      ) : null}

      {activeDimensions.length > 0 ? (
        <div className="sticky -top-4 z-10 -mx-4 flex max-h-[25dvh] flex-wrap items-center gap-2 overflow-y-auto border-b bg-background px-4 py-3 first:-mt-4">
          {activeDimensions.map((field) => {
            const displayValue = formatMetricLabel(
              filters[field] ?? '',
              field,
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
                  onClick={() => updateFilter(field, undefined)}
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
              size="xs"
              onClick={clearAllDimensionFilters}
              className="text-muted-foreground"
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
          if (next === 'trend' || next === 'heatmap') setViewMode(next)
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
                if (next === 'visits' || next === 'visitors') setHeatmapMetric(next)
              }}
            >
              <SelectTrigger
                className="w-30"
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
