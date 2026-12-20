import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { generateCsv } from '#shared/utils/csv'
import { toErrorMessage } from '#shared/utils/error'
import { createExportFilename } from '#shared/utils/export-file'
import { CheckConfigForm } from '@/components/dashboard/check/ConfigForm'
import { CheckResultsTable } from '@/components/dashboard/check/ResultsTable'
import { CheckStatusTabs } from '@/components/dashboard/check/StatusTabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useLinkCheck } from '@/hooks/use-link-check'
import { saveAsCsv } from '@/lib/file'
import type { LinkCheckConfig, LinkCheckResult } from '@/types'

export const Route = createFileRoute('/dashboard/check')({
  ssr: false,
  component: CheckPage,
})

function CheckPage() {
  const { t } = useTranslation()
  const {
    hasLinks,
    totalCount,
    results,
    loadingLinks,
    checking,
    wasStopped,
    loadLinks,
    startCheck,
    stopCheck,
    clearResults,
  } = useLinkCheck()

  const [activeFilter, setActiveFilter] = useState('abnormal')

  const checkedCount = results.length
  const normalCount = useMemo(() => results.filter((item) => item.ok).length, [results])
  const abnormalCount = useMemo(() => results.filter((item) => !item.ok).length, [results])
  const networkErrorCount = useMemo(
    () => results.filter((item) => item.status === 0).length,
    [results],
  )
  const progress = totalCount ? Math.round((checkedCount / totalCount) * 100) : 0
  const hasResults = results.length > 0
  const completed = hasLinks && checkedCount === totalCount && !checking && !wasStopped

  const filteredResults = useMemo(() => {
    if (activeFilter === 'all') return results
    if (activeFilter === 'abnormal') return results.filter((result) => !result.ok)
    if (activeFilter.startsWith('status:')) {
      const code = Number(activeFilter.replace('status:', ''))
      return results.filter((result) => result.status === code)
    }
    return results
  }, [activeFilter, results])

  const emptyMessage = !hasResults
    ? t('check.empty.not_started')
    : completed && activeFilter === 'abnormal' && abnormalCount === 0
      ? t('check.empty.no_broken_links')
      : t('check.empty.no_matching_results')

  const reloadLinks = useCallback(async () => {
    try {
      await loadLinks()
      setActiveFilter('abnormal')
    } catch (error) {
      console.error(error)
      toast.error(t('check.messages.load_failed'), {
        description: toErrorMessage(error),
      })
    }
  }, [loadLinks, t])

  useEffect(() => {
    void loadLinks().catch((error) => {
      console.error(error)
      toast.error(t('check.messages.load_failed'), {
        description: toErrorMessage(error),
      })
    })
  }, [loadLinks, t])

  const handleStart = async (config: LinkCheckConfig) => {
    try {
      setActiveFilter('abnormal')
      const outcome = await startCheck(config)
      if (outcome === 'stopped') toast(t('check.messages.stopped'))
      else if (outcome === 'completed') toast(t('check.messages.completed'))
    } catch (error) {
      console.error(error)
      toast.error(t('check.messages.load_failed'), {
        description: toErrorMessage(error),
      })
    }
  }

  const handleExport = () => {
    const rows = results.filter((result) => !result.ok)
    if (!rows.length) return

    const resultText = (result: LinkCheckResult) => {
      if (result.status === 0) return t('check.result.network_error')
      return result.ok ? t('check.result.normal') : t('check.result.broken')
    }

    const header = [
      'slug',
      'url',
      'status',
      'result',
      'error',
      'duration',
      'checkedAt',
      'detailUrl',
    ]
    const body = rows.map((result) => [
      result.slug,
      result.url,
      result.status,
      resultText(result),
      result.error ?? '',
      result.duration,
      result.checkedAt,
      `${window.location.origin}/dashboard/link?slug=${encodeURIComponent(result.slug)}`,
    ])

    saveAsCsv(generateCsv(header, body), createExportFilename('sink-link-check', 'csv'))
  }

  const statCards = [
    { key: 'total', label: t('check.stats.total'), value: totalCount },
    { key: 'checked', label: t('check.stats.checked'), value: checkedCount },
    { key: 'normal', label: t('check.stats.normal'), value: normalCount },
    { key: 'abnormal', label: t('check.stats.abnormal'), value: abnormalCount },
    {
      key: 'network_error',
      label: t('check.stats.network_error'),
      value: networkErrorCount,
      span: true,
    },
  ]

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{t('nav.check')}</h1>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t('check.title')}</h2>
          </CardTitle>
          <CardDescription>{t('check.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <CheckConfigForm
            checking={checking}
            loadingLinks={loadingLinks}
            hasLinks={hasLinks}
            hasResults={hasResults}
            exportDisabled={checking || abnormalCount === 0}
            onStart={(config) => {
              void handleStart(config)
            }}
            onStop={stopCheck}
            onClear={() => {
              clearResults()
              setActiveFilter('abnormal')
            }}
            onExport={handleExport}
            onReload={() => {
              void reloadLinks()
            }}
          />
        </CardContent>
      </Card>

      <section aria-label={t('check.title')} className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {statCards.map((card) => (
          <Card
            key={card.key}
            size="sm"
            className={card.span ? 'col-span-2 lg:col-span-1' : undefined}
          >
            <CardHeader>
              <CardDescription>{card.label}</CardDescription>
              <CardTitle className="tabular-nums">
                <h3 aria-label={`${card.label}: ${card.value}`}>{card.value}</h3>
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t('check.progress.title')}</h2>
          </CardTitle>
          <CardDescription className="tabular-nums">
            {wasStopped
              ? t('check.progress.stopped')
              : t('check.progress.description', { checked: checkedCount, total: totalCount })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Progress
            value={progress}
            aria-label={t('check.progress.title')}
            aria-valuetext={t('check.progress.description', {
              checked: checkedCount,
              total: totalCount,
            })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t('check.results.title')}</h2>
          </CardTitle>
          <CardDescription>{t('check.results.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CheckStatusTabs value={activeFilter} onChange={setActiveFilter} results={results} />
          <CheckResultsTable results={filteredResults} emptyMessage={emptyMessage} />
        </CardContent>
      </Card>
    </div>
  )
}
