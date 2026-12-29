import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
import {
  TreemapCells,
  TreemapChart,
  treemapLegendItems,
  TreemapLabels,
  TreemapTooltip,
} from '@/components/charts/treemap'
import { CardContent } from '@/components/ui/card'
import { formatNumber, formatPercent } from '@/lib/number'
import type { MetricItem } from '@/types'

import { MetricLegendRow } from './MetricCardViews'

export default function MetricTreemap({
  items,
  name,
  type,
}: {
  items: MetricItem[]
  name: string
  type: MetricField
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const { t, i18n } = useTranslation()
  const positiveItems = useMemo(() => items.filter((item) => item.count > 0), [items])
  const data = useMemo(
    () => ({
      name,
      children: positiveItems.map((item) => ({
        name: item.name || t('dashboard.none'),
        value: item.count,
      })),
    }),
    [positiveItems, name, t],
  )
  const legend = useMemo(() => treemapLegendItems(data, { sort: false }).slice(0, 5), [data])
  return (
    <CardContent dir="ltr" className="min-h-0 flex-1">
      <TreemapChart
        data={data}
        className="min-h-0 flex-1"
        sort={false}
        hoveredId={hoveredId}
        onHoverChange={setHoveredId}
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
      <div className="space-y-1">
        {legend.map((entry, index) => {
          const item = positiveItems[index]!
          return (
            <MetricLegendRow
              key={entry.id}
              type={type}
              name={item.name}
              label={entry.label}
              color={entry.color}
              value={item.count}
              percent={item.percent}
              highlighted={entry.id === hoveredId}
              onHighlight={(active) => setHoveredId(active ? entry.id : null)}
            />
          )
        })}
      </div>
    </CardContent>
  )
}
