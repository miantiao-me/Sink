import { useTranslation } from 'react-i18next'

import { ANALYSIS_METRIC_GROUPS as TABS } from '@/hooks/use-analysis-queries'

import { AnalysisLocations } from './Locations'
import { MetricsGroup } from './MetricsGroup'

const OVERVIEW_REFERER_TABS = [...TABS.referer, 'slug', 'domain'] as const

export function AnalysisMetricsSection({ linkId }: { linkId?: string }) {
  const { t } = useTranslation()

  const translateTabs = (keys: readonly string[]) =>
    keys.map((tab) => t(`dashboard.metrics.${tab}`))

  const refererTabs = linkId ? TABS.referer : OVERVIEW_REFERER_TABS

  return (
    <section aria-label={t('dashboard.details')} className="grid gap-4 lg:grid-cols-12">
      <AnalysisLocations linkId={linkId} className="col-span-1 lg:col-span-7" />
      <MetricsGroup
        linkId={linkId}
        className="lg:col-span-5"
        tabs={translateTabs(TABS.location)}
        rawTabs={TABS.location}
      />
      <MetricsGroup
        linkId={linkId}
        className="lg:col-span-6"
        tabs={translateTabs(refererTabs)}
        rawTabs={refererTabs}
      />
      <MetricsGroup
        linkId={linkId}
        className="lg:col-span-6"
        tabs={translateTabs(TABS.time)}
        rawTabs={TABS.time}
      />
      <MetricsGroup
        linkId={linkId}
        className="lg:col-span-6"
        tabs={translateTabs(TABS.device)}
        rawTabs={TABS.device}
      />
      <MetricsGroup
        linkId={linkId}
        className="lg:col-span-6"
        tabs={translateTabs(TABS.browser)}
        rawTabs={TABS.browser}
      />
    </section>
  )
}
