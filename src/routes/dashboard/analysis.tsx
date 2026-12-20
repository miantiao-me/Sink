import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { AnalysisPanel } from '@/components/dashboard/analysis/AnalysisPanel'
import { DashboardHeaderActions } from '@/components/dashboard/DashboardHeaderActions'
import { DatePicker } from '@/components/dashboard/DatePicker'
import { DomainFilter } from '@/components/dashboard/DomainFilter'
import { DashboardFilters } from '@/components/dashboard/Filters'
import { useDashboardAnalysisRouteState } from '@/hooks/use-dashboard-route-state'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

export const Route = createFileRoute('/dashboard/analysis')({
  ssr: false,
  component: AnalysisPage,
})

function AnalysisPage() {
  const { t } = useTranslation()
  const filters = useAnalysisStore((state) => state.filters)
  const updateFilter = useAnalysisStore((state) => state.updateFilter)

  useDashboardAnalysisRouteState()

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{t('nav.analysis')}</h1>
      <DashboardHeaderActions>
        <DatePicker />
        <DomainFilter value={filters.domain} onChange={(value) => updateFilter('domain', value)} />
        <DashboardFilters filters={filters} onChange={(key, value) => updateFilter(key, value)} />
      </DashboardHeaderActions>

      <AnalysisPanel />
    </div>
  )
}
