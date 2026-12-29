import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isAbnormalLinkCheckResult } from '@/lib/link-check'
import type { LinkCheckResult } from '@/types'

export interface CheckStatusTabsProps {
  value: string
  onChange: (value: string) => void
  results: LinkCheckResult[]
}

export function CheckStatusTabs({ value, onChange, results }: CheckStatusTabsProps) {
  const { t } = useTranslation()

  const abnormalCount = useMemo(() => results.filter(isAbnormalLinkCheckResult).length, [results])
  const skippedCount = results.filter((result) => result.skipped).length
  const statusItems = useMemo(() => {
    const counts = new Map<number, number>()
    for (const result of results) {
      if (isAbnormalLinkCheckResult(result)) {
        counts.set(result.status, (counts.get(result.status) ?? 0) + 1)
      }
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
      className="max-w-full min-w-0"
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
          {skippedCount > 0 ? (
            <TabsTrigger value="skipped" className="shrink-0">
              {t('check.tabs.status', { status: t('check.result.skipped'), count: skippedCount })}
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="all" className="shrink-0">
            {t('check.tabs.all', { count: results.length })}
          </TabsTrigger>
        </TabsList>
      </div>
    </Tabs>
  )
}
