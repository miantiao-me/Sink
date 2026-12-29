import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
import { formatCompactCount } from '#shared/utils/number'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { ChartEffect } from '@/components/dashboard/ChartEffect'
import { CardContent, CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatNumber, formatPercent } from '@/lib/number'
import type { MetricItem } from '@/types'

import { MetricDetailsDialog, MetricFooterSkeleton } from './MetricDetailsDialog'
import { MetricName } from './MetricName'

export function MetricRanking({
  items,
  type,
  title,
}: {
  items?: MetricItem[]
  type: MetricField
  title: string
}) {
  const { i18n } = useTranslation()
  const limit = 9
  const rows = items?.slice(0, limit) ?? []
  const count = (item: MetricItem) => (
    <span className="flex shrink-0 items-baseline justify-end gap-2 tabular-nums">
      <span title={formatNumber(item.count, i18n.language)}>
        {formatCompactCount(item.count, i18n.language)}
      </span>
      <span dir="ltr" className="w-12 text-right text-xs text-muted-foreground rtl:text-left">
        {item.percent != null && formatPercent(item.percent, i18n.language)}
      </span>
    </span>
  )

  return (
    <>
      <CardContent className="min-h-0 flex-1">
        {!items ? (
          <div>
            {Array.from({ length: limit }, (_, index) => (
              <div key={index} className="h-11">
                <div className="flex h-6 items-center justify-between">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="mt-1 h-2 w-full" />
              </div>
            ))}
          </div>
        ) : rows.length ? (
          <div className="relative shrink-0 overflow-hidden">
            {/* Share one scale across rows. Shift each bar below its label. */}
            <div className="absolute inset-x-0 top-7 h-full rtl:-scale-x-100" aria-hidden="true">
              <BarChart
                className="h-full"
                aspectRatio="auto"
                orientation="horizontal"
                data={rows.map(({ count }, index) => ({ name: String(index), count }))}
                barGap={0}
                barWidth={8}
                margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                animationDuration={500}
              >
                <Bar dataKey="count" fill="var(--chart-1)" lineCap={4} />
                <ChartEffect />
              </BarChart>
            </div>
            {rows.map((item) => (
              <div key={item.name} className="group/metric relative h-11">
                <div className="flex h-6 items-center justify-between gap-3">
                  <MetricName type={type} name={item.name} compact />
                  {count(item)}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
      {!items ? (
        <MetricFooterSkeleton />
      ) : items.length > limit ? (
        <CardFooter>
          <MetricDetailsDialog title={title} metrics={items} type={type} />
        </CardFooter>
      ) : null}
    </>
  )
}
