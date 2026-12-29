import { createFileRoute } from '@tanstack/react-router'
import { Pause, Play } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { AnalyticsFilters } from '@/components/dashboard/analysis/AnalyticsFilters'
import { DashboardHeaderActions } from '@/components/dashboard/DashboardHeaderActions'
import { DomainFilter } from '@/components/dashboard/DomainFilter'
import { DashboardFilters } from '@/components/dashboard/Filters'
import { RealtimeChart } from '@/components/dashboard/realtime/RealtimeChart'
import { RealtimeGlobe } from '@/components/dashboard/realtime/RealtimeGlobe'
import { RealtimeLogs } from '@/components/dashboard/realtime/RealtimeLogs'
import { TimePicker } from '@/components/dashboard/TimePicker'
import { Button } from '@/components/ui/button'
import { useDashboardRealtimeRouteState } from '@/hooks/use-dashboard-route-state'
import { useDocumentVisibility } from '@/hooks/use-document-visibility'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

export const Route = createFileRoute('/dashboard/realtime')({
  ssr: false,
  component: RealtimePage,
})

function RealtimePage() {
  const { t } = useTranslation()
  const range = useRealtimeStore((state) => state.timeRange)
  const filters = useRealtimeStore((state) => state.filters)
  const isPaused = useRealtimeStore((state) => state.isPaused)
  const togglePaused = useRealtimeStore((state) => state.togglePaused)
  const updateFilter = useRealtimeStore((state) => state.updateFilter)
  const refreshTimeRange = useRealtimeStore((state) => state.refreshTimeRange)
  const visibility = useDocumentVisibility()

  useDashboardRealtimeRouteState()

  useEffect(() => {
    if (isPaused || visibility !== 'visible') return

    refreshTimeRange()
    const timer = setInterval(refreshTimeRange, 10_000)
    return () => clearInterval(timer)
  }, [isPaused, visibility, refreshTimeRange])

  return (
    <div className="flex w-full flex-col gap-4 lg:h-full lg:min-h-80">
      <h1 className="sr-only">{t('nav.realtime')}</h1>

      <DashboardHeaderActions>
        <Button
          type="button"
          variant="outline"
          aria-label={t(isPaused ? 'dashboard.realtime.resume' : 'dashboard.realtime.pause')}
          aria-pressed={isPaused}
          onClick={togglePaused}
        >
          {isPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {t(isPaused ? 'dashboard.realtime.resume' : 'dashboard.realtime.pause')}
        </Button>
        <TimePicker />
        <DomainFilter value={filters.domain} onChange={(value) => updateFilter('domain', value)} />
        <DashboardFilters filters={filters} onChange={(key, value) => updateFilter(key, value)} />
      </DashboardHeaderActions>

      <AnalyticsFilters
        sticky
        range={range}
        filters={filters}
        onChange={(next) => useRealtimeStore.setState({ filters: next, pulses: {} })}
      />
      <div className="relative flex w-full flex-col gap-4 lg:block lg:min-h-0 lg:flex-1">
        <RealtimeChart className="z-10 lg:absolute lg:top-0 lg:left-0" />

        <div className="aspect-square lg:absolute lg:inset-0 lg:aspect-auto">
          <RealtimeGlobe className="size-full" />
        </div>

        <RealtimeLogs className="z-10 h-100 lg:absolute lg:top-0 lg:right-0 lg:h-full" />
      </div>
    </div>
  )
}
