import { createFileRoute } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { generateCsv } from '#shared/utils/csv'
import { toErrorMessage } from '#shared/utils/error'
import { createExportFilename } from '#shared/utils/export-file'
import { CheckConfigForm } from '@/components/dashboard/check/ConfigForm'
import { CheckResultsTable } from '@/components/dashboard/check/ResultsTable'
import { CheckStatusTabs } from '@/components/dashboard/check/StatusTabs'
import { DeleteLinkDialog } from '@/components/dashboard/links/DeleteLinkDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useLinkCheck } from '@/hooks/use-link-check'
import { saveAsCsv } from '@/lib/file'
import { getDashboardLinkDetailUrl } from '@/lib/link-check'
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
    phase,
    loadLinks,
    reloadLinks,
    startCheck,
    stopCheck,
    clearResults,
    removeResultsBySlugs,
  } = useLinkCheck()

  const checking = phase === 'checking'
  const wasStopped = phase === 'stopped'
  const [activeFilter, setActiveFilter] = useState('abnormal')
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(() => new Set())
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)

  const handleToggleSlug = useCallback((slug: string) => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev)
      if (next.has(slug)) next.delete(slug)
      else next.add(slug)
      return next
    })
  }, [])

  const handleToggleAll = useCallback((slugs: string[], checked: boolean) => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev)
      for (const slug of slugs) {
        if (checked) next.add(slug)
        else next.delete(slug)
      }
      return next
    })
  }, [])

  const checkedCount = results.length
  const normalCount = useMemo(() => results.filter((item) => item.ok).length, [results])
  const abnormalCount = checkedCount - normalCount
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

  const reportLoadFailure = useCallback(
    (error: unknown) => {
      toast.error(t('check.messages.load_failed'), { description: toErrorMessage(error) })
    },
    [t],
  )

  useEffect(() => {
    void loadLinks().catch(reportLoadFailure)
  }, [loadLinks, reportLoadFailure])

  const handleStart = async (config: LinkCheckConfig) => {
    try {
      setActiveFilter('abnormal')
      setSelectedSlugs(new Set())
      const outcome = await startCheck(config)
      if (outcome === 'stopped') toast(t('check.messages.stopped'))
      else if (outcome === 'completed') toast(t('check.messages.completed'))
    } catch (error) {
      reportLoadFailure(error)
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
      `${window.location.origin}${getDashboardLinkDetailUrl(result.slug)}`,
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
            loadingLinks={phase === 'loading'}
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
              setSelectedSlugs(new Set())
            }}
            onExport={handleExport}
            onReload={() => {
              void reloadLinks()
                .then(() => {
                  setActiveFilter('abnormal')
                  setSelectedSlugs(new Set())
                })
                .catch(reportLoadFailure)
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CheckStatusTabs value={activeFilter} onChange={setActiveFilter} results={results} />
            {selectedSlugs.size > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t('links.batch.selected', { count: selectedSlugs.size })}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedSlugs(new Set())}
                >
                  {t('dashboard.clear_selection')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={checking || phase === 'loading'}
                  onClick={() => setBatchDeleteOpen(true)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  {t('links.batch.delete_selected')}
                </Button>
              </div>
            ) : null}
          </div>
          <CheckResultsTable
            results={filteredResults}
            emptyMessage={emptyMessage}
            selectedSlugs={selectedSlugs}
            selectionDisabled={checking || phase === 'loading'}
            onToggleSlug={handleToggleSlug}
            onToggleAll={handleToggleAll}
          />
        </CardContent>
      </Card>

      <DeleteLinkDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        slugs={[...selectedSlugs]}
        onDeleted={(deletedSlugs) => {
          removeResultsBySlugs(deletedSlugs)
          setSelectedSlugs((prev) => {
            const next = new Set(prev)
            for (const slug of deletedSlugs) next.delete(slug)
            return next
          })
        }}
      />
    </div>
  )
}
