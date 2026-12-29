import { useTranslation } from 'react-i18next'
import { VList } from 'virtua'

import type { MetricField } from '#shared/schemas/analytics'
import { formatNumber, formatPercent } from '@/lib/number'
import type { MetricItem } from '@/types'

import { MetricName } from './MetricName'

export interface MetricsListProps {
  metrics: MetricItem[]
  type: MetricField
  onFilter: () => void
}

export function MetricsList({ metrics, type, onFilter }: MetricsListProps) {
  const { i18n } = useTranslation()

  return (
    <div className="h-[min(60dvh,28rem)] text-sm">
      <VList style={{ height: '100%' }}>
        {metrics.map((metric, index) => {
          const percent = metric.percent
          return (
            <div
              key={`${metric.name}-${index}`}
              className="group/metric rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50 motion-reduce:transition-none"
            >
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="min-w-5 text-end font-mono text-xs/5 text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 basis-48 leading-5">
                  <MetricName name={metric.name} type={type} onFilter={onFilter} />
                </div>
                <div className="ms-auto flex shrink-0 items-baseline gap-2 text-end font-medium tabular-nums">
                  {formatNumber(metric.count, i18n.language)}{' '}
                  {percent != null && (
                    <span
                      dir="ltr"
                      className="min-w-12 text-xs font-normal text-muted-foreground rtl:text-left"
                    >
                      {formatPercent(percent, i18n.language)}
                    </span>
                  )}
                </div>
              </div>
              {percent != null && (
                <div
                  aria-hidden="true"
                  className="ms-8 mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-chart-1 motion-safe:transition-[width]"
                    style={{ width: `${Math.min(100, percent)}%`, minWidth: percent > 0 ? 2 : 0 }}
                  />
                </div>
              )}
            </div>
          )
        })}
      </VList>
    </div>
  )
}
