import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

import { MetricCard } from './MetricCard'

export interface MetricsGroupProps {
  tabs: readonly string[]
  rawTabs: readonly string[]
  linkId?: string
  className?: string
}

export function MetricsGroup({ tabs, rawTabs, linkId, className }: MetricsGroupProps) {
  return (
    <Tabs defaultValue={rawTabs[0]} className={cn('flex flex-col lg:h-[500px]', className)}>
      <div className="max-w-full shrink-0 overflow-x-auto p-1">
        <TabsList className="min-w-max">
          {tabs.map((label, index) => (
            <TabsTrigger key={rawTabs[index]} value={rawTabs[index]!}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((label, index) => (
        <TabsContent key={rawTabs[index]} value={rawTabs[index]!} className="min-h-0 flex-1">
          <MetricCard type={rawTabs[index]!} name={label} linkId={linkId} className="h-full" />
        </TabsContent>
      ))}
    </Tabs>
  )
}
