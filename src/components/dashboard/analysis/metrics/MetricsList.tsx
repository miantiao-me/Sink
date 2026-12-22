import { useTranslation } from 'react-i18next'
import { VList } from 'virtua'

import { formatNumber } from '@/lib/number'
import type { MetricItem } from '@/types'

import { MetricName } from './MetricName'

export interface MetricsListProps {
  metrics: MetricItem[]
  type: string
  viewportHeight?: number
}

export function MetricsList({ metrics, type, viewportHeight = 342 }: MetricsListProps) {
  const { t, i18n } = useTranslation()

  return (
    <div className="w-full text-sm">
      <div className="flex justify-between border-b leading-[48px] transition-colors hover:bg-muted/50 motion-reduce:transition-none">
        <div className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
          {t('dashboard.name')}
        </div>
        <div className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">
          {t('dashboard.count')}
        </div>
      </div>
      <VList style={{ height: `${viewportHeight}px` }}>
        {metrics.map((metric, index) => {
          const percent = metric.percent ?? 0
          return (
            <div
              key={`${metric.name}-${index}`}
              className="border-b px-4 py-2 transition-colors hover:bg-muted/50 motion-reduce:transition-none"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 leading-5">
                  <MetricName name={metric.name} type={type} />
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  {formatNumber(metric.count, i18n.language)}{' '}
                  <span className="text-xs text-muted-foreground">({percent}%)</span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, percent))}%`,
                    backgroundColor: 'var(--chart-1)',
                  }}
                />
              </div>
            </div>
          )
        })}
      </VList>
    </div>
  )
}
