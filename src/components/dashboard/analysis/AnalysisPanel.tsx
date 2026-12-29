import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { Link } from '@/types'

import { AnalyticsFilters } from './AnalyticsFilters'
import { AnalysisChartBody } from './ChartBody'
import { AnalysisCounters } from './Counters'
import { AnalysisHeatmap } from './Heatmap'
import { AnalysisMetricsSection } from './metrics/MetricsSection'

export function AnalysisPanel({ link = null }: { link?: Link | null }) {
  const { t } = useTranslation()
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)
  const setViewMode = useAnalysisStore((state) => state.setViewMode)
  const setHeatmapMetric = useAnalysisStore((state) => state.setHeatmapMetric)
  const range = useAnalysisStore((state) => state.dateRange)
  const linkId = link?.id

  return (
    <div className="space-y-6">
      {link ? (
        <h2 className="text-xl/10 font-bold">{t('dashboard.stats', { slug: link.slug })}</h2>
      ) : null}

      <AnalyticsFilters
        sticky
        range={range}
        filters={filters}
        linkId={linkId}
        onChange={(next) => useAnalysisStore.setState({ filters: next })}
      />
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
