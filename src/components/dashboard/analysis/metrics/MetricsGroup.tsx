import { ChartBar, ChartNoAxesColumn, ChartPie, CircleDot, List, PanelsTopLeft } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

import { MetricCard } from './MetricCard'
import type { MetricViewMode } from './MetricCardViews'

const VIEW_ICONS = {
  list: List,
  treemap: PanelsTopLeft,
  bar: ChartBar,
  ring: CircleDot,
  donut: ChartPie,
  lollipop: ChartNoAxesColumn,
}

function viewsFor(type: string): readonly MetricViewMode[] {
  switch (type) {
    case 'deviceType':
    case 'browserType':
      return ['donut', 'list', 'ring']
    case 'os':
    case 'browser':
      return ['bar', 'list', 'donut']
    case 'language':
    case 'timezone':
    case 'utm_source':
    case 'utm_campaign':
      return ['lollipop', 'list', 'bar']
    case 'country':
    case 'region':
    case 'city':
      return ['list', 'bar', 'lollipop']
    case 'referer':
      return ['list', 'treemap']
    case 'slug':
    case 'domain':
      return ['treemap', 'list', 'bar']
    case 'device':
      return ['bar', 'list']
    default:
      return ['list', 'bar']
  }
}

export interface MetricsGroupProps {
  tabs: readonly string[]
  rawTabs: readonly MetricField[]
  linkId?: string
  className?: string
}

export function MetricsGroup({ tabs, rawTabs, linkId, className }: MetricsGroupProps) {
  const { t } = useTranslation()
  const [active, setActive] = useState(rawTabs[0]!)
  const [views, setViews] = useState<Record<string, MetricViewMode>>({})
  const options = viewsFor(active)
  const view = views[active] ?? options[0]!

  return (
    <Tabs
      value={active}
      onValueChange={(value) => {
        const next = rawTabs.find((tab) => tab === value)
        if (next) setActive(next)
      }}
      className={cn('h-125 min-w-0', className)}
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0 overflow-x-auto">
          <TabsList>
            {tabs.map((label, index) => (
              <TabsTrigger key={rawTabs[index]} value={rawTabs[index]!}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {options.map((id) => {
            const Icon = VIEW_ICONS[id]
            return (
              <Button
                key={id}
                type="button"
                size="icon-sm"
                variant={view === id ? 'secondary' : 'ghost'}
                aria-label={`${tabs[rawTabs.indexOf(active)]}: ${t(`dashboard.view_${id}`)}`}
                aria-pressed={view === id}
                onClick={() => setViews((prev) => ({ ...prev, [active]: id }))}
              >
                <Icon aria-hidden="true" />
              </Button>
            )
          })}
        </div>
      </div>
      {tabs.map((label, index) => (
        <TabsContent key={rawTabs[index]} value={rawTabs[index]!} className="min-h-0 flex-1">
          <MetricCard type={rawTabs[index]!} name={label} linkId={linkId} viewMode={view} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
