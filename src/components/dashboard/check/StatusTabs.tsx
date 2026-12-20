import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { LinkCheckResult } from '@/types'

export interface CheckStatusTabsProps {
  value: string
  onChange: (value: string) => void
  results: LinkCheckResult[]
}

export function CheckStatusTabs({ value, onChange, results }: CheckStatusTabsProps) {
  const { t } = useTranslation()

  const abnormalCount = useMemo(() => results.filter((result) => !result.ok).length, [results])
  const statusItems = useMemo(() => {
    const counts = new Map<number, number>()
    for (const result of results) {
      if (!result.ok) counts.set(result.status, (counts.get(result.status) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a - b)
      .map(([status, count]) => ({
        status,
        count,
        value: `status:${status}`,
      }))
  }, [results])

  return (
    <Tabs
      value={value}
      onValueChange={(next) => typeof next === 'string' && onChange(next)}
      className="w-full"
    >
      <div className="max-w-full overflow-x-auto p-1">
        <TabsList className="min-w-max justify-start tabular-nums">
          <TabsTrigger value="abnormal" className="shrink-0">
            {t('check.tabs.abnormal', { count: abnormalCount })}
          </TabsTrigger>
          {statusItems.map((item) => (
            <TabsTrigger key={item.value} value={item.value} className="shrink-0">
              {t('check.tabs.status', { status: item.status, count: item.count })}
            </TabsTrigger>
          ))}
          <TabsTrigger value="all" className="shrink-0">
            {t('check.tabs.all', { count: results.length })}
          </TabsTrigger>
        </TabsList>
      </div>
    </Tabs>
  )
}
