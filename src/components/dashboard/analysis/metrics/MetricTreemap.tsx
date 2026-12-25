import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  TreemapCells,
  TreemapChart,
  TreemapLabels,
  TreemapTooltip,
} from '@/components/charts/treemap'
import { CardContent } from '@/components/ui/card'
import { formatNumber, formatPercent } from '@/lib/number'
import type { MetricItem } from '@/types'

export default function MetricTreemap({ items, name }: { items: MetricItem[]; name: string }) {
  const { t, i18n } = useTranslation()
  const data = useMemo(
    () => ({
      name,
      children: items.map((item) => ({
        name: item.name || t('dashboard.none'),
        value: item.count,
      })),
    }),
    [items, name, t],
  )
  return (
    <CardContent dir="ltr" className="min-h-0 flex-1">
      <TreemapChart
        data={data}
        className="h-full"
        aspectRatio="auto"
        animationDuration={500}
        stagger={80}
      >
        <TreemapCells radius={4} />
        <TreemapLabels />
        <TreemapTooltip
          content={(info) => (
            <div className="max-w-64 px-3 py-2 text-xs wrap-anywhere">
              <p className="font-medium">{info.name}</p>
              <p className="tabular-nums">
                {formatNumber(info.value, i18n.language)} ·{' '}
                {formatPercent(info.shareOfTotal * 100, i18n.language)}
              </p>
            </div>
          )}
        />
      </TreemapChart>
    </CardContent>
  )
}
