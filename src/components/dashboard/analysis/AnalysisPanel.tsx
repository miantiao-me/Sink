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
import type { AnalysisView, HeatmapMetric } from '@/lib/dashboard-query'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { Link } from '@/types'

import { AnalysisChartBody } from './ChartBody'
import { AnalysisCounters } from './Counters'
import { AnalysisHeatmap } from './Heatmap'
import { AnalysisMetricsSection } from './metrics/MetricsSection'

const UTM_FIELDS = ['utm_source', 'utm_campaign'] as const

export function AnalysisPanel({ link = null }: { link?: Link | null }) {
  const { t } = useTranslation()
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)
  const setViewMode = useAnalysisStore((state) => state.setViewMode)
  const setHeatmapMetric = useAnalysisStore((state) => state.setHeatmapMetric)
  const clearUtmFilter = useAnalysisStore((state) => state.clearUtmFilter)

  const activeUtmFields = UTM_FIELDS.filter((field) => filters[field] !== undefined)
  const linkId = link?.id

  return (
    <div className="space-y-6">
      {link ? (
        <h2 className="text-xl/10 font-bold">{t('dashboard.stats', { slug: link.slug })}</h2>
      ) : null}

      {activeUtmFields.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {activeUtmFields.map((field) => (
            <div key={field} className="flex max-w-full min-w-0 items-center gap-2">
              <Badge variant="secondary" className="min-w-0">
                <span className="truncate">
                  {t(`dashboard.metrics.${field}`)}: {filters[field] || t('dashboard.none')}
                </span>
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`${t('dashboard.clear_selection')} ${t(`dashboard.metrics.${field}`)}`}
                onClick={() => clearUtmFilter(field)}
              >
                {t('dashboard.clear_selection')}
              </Button>
            </div>
          ))}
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
