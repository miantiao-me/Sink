import { createFileRoute } from '@tanstack/react-router'
import { Download, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
import { ClearResultsDialog } from '@/components/dashboard/check/ClearResultsDialog'
import { CheckConfigForm } from '@/components/dashboard/check/ConfigForm'
import { CheckResultsTable } from '@/components/dashboard/check/ResultsTable'
import { CheckStatusTabs } from '@/components/dashboard/check/StatusTabs'
import { DeleteLinkDialog } from '@/components/dashboard/links/DeleteLinkDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useLinkCheck } from '@/hooks/use-link-check'
import { getApiErrorMessage } from '@/lib/api'
import { exportAbnormalCheckResultsCsv, isAbnormalLinkCheckResult } from '@/lib/link-check'
import type { LinkCheckConfig } from '@/types'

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
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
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

  const processedCount = results.length
  const normalCount = useMemo(() => results.filter((item) => item.ok).length, [results])
  const abnormalCount = useMemo(() => results.filter(isAbnormalLinkCheckResult).length, [results])
  const checkedCount = normalCount + abnormalCount
  const hasSkipped = processedCount > checkedCount
  const networkErrorCount = useMemo(
    () => results.filter((item) => item.status === 0 && !item.skipped).length,
    [results],
  )
  const progress = totalCount ? Math.round((processedCount / totalCount) * 100) : 0
  const hasResults = results.length > 0
  const completed = hasLinks && processedCount === totalCount && !checking && !wasStopped

  const filteredResults = useMemo(() => {
    if (activeFilter === 'all') return results
    if (activeFilter === 'abnormal') return results.filter(isAbnormalLinkCheckResult)
    if (activeFilter === 'skipped') return results.filter((result) => result.skipped)
    if (activeFilter.startsWith('status:')) {
      const code = Number(activeFilter.replace('status:', ''))
      return results.filter((result) => !result.skipped && result.status === code)
    }
    return results
  }, [activeFilter, results])

  const emptyMessage = !hasResults
    ? t('check.empty.not_started')
    : completed && !hasSkipped && activeFilter === 'abnormal' && abnormalCount === 0
      ? t('check.empty.no_broken_links')
      : t('check.empty.no_matching_results')

  const reportLoadFailure = useCallback(
    (error: unknown) => {
      toast.error(t('check.messages.load_failed'), { description: getApiErrorMessage(error) })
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
      if (outcome === 'stopped') toast.info(t('check.messages.stopped'))
      else if (outcome === 'completed') toast.success(t('check.messages.completed'))
    } catch (error) {
      reportLoadFailure(error)
    }
  }

  const handleExport = () => {
    exportAbnormalCheckResultsCsv(results, (key) => t(key), window.location.origin)
  }

  const progressText = t('check.progress.description', {
    checked: processedCount,
    total: totalCount,
  })
  const stats = [
    { key: 'checked', label: t('check.stats.checked'), value: checkedCount },
    { key: 'normal', label: t('check.stats.normal'), value: normalCount },
    { key: 'abnormal', label: t('check.stats.abnormal'), value: abnormalCount },
    {
      key: 'network_error',
      label: t('check.stats.network_error'),
      value: networkErrorCount,
    },
  ]

  return (
    <div className="@container space-y-4">
      <h1 className="sr-only">{t('nav.check')}</h1>

      <div className="grid min-w-0 grid-cols-1 gap-4 @4xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t('check.title')}</h2>
            </CardTitle>
            <CardDescription>{t('check.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <CheckConfigForm
              phase={phase}
              hasLinks={hasLinks}
              onStart={(config) => {
                void handleStart(config)
              }}
              onStop={stopCheck}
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

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t('check.progress.title')}</h2>
            </CardTitle>
            <CardDescription className="tabular-nums">
              {wasStopped ? t('check.progress.stopped') + ' · ' : null}
              {progressText}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 justify-between gap-4">
            <Progress
              value={progress}
              aria-label={t('check.progress.title')}
              aria-valuetext={progressText}
            />
            <dl className="grid grid-cols-2 gap-4 tabular-nums">
              {stats.map((stat) => (
                <div key={stat.key}>
                  <dt className="text-muted-foreground">{stat.label}</dt>
                  <dd className="text-xl font-medium">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle>
              <h2>{t('check.results.title')}</h2>
            </CardTitle>
            <CardDescription>{t('check.results.description')}</CardDescription>
          </div>
          {hasResults ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={checking || abnormalCount === 0}
                onClick={handleExport}
              >
                <Download aria-hidden="true" />
                {t('check.actions.export')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={checking || phase === 'loading'}
                onClick={() => setClearDialogOpen(true)}
              >
                {t('check.actions.clear')}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="gap-4">
          {hasSkipped ? (
            <p className="text-sm text-muted-foreground">
              {t('check.results.skipped_description')}
            </p>
          ) : null}
          {hasResults ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CheckStatusTabs value={activeFilter} onChange={setActiveFilter} results={results} />
              {selectedSlugs.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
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
          ) : null}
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

      <ClearResultsDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        onConfirm={() => {
          clearResults()
          setActiveFilter('abnormal')
          setSelectedSlugs(new Set())
        }}
      />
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
