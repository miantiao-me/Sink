import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { getFormatLocale } from '@/lib/i18n'
import { useMigrationStore } from '@/stores/useMigrationStore'

export function MigrateD1() {
  const { t, i18n } = useTranslation()
  const phase = useMigrationStore((state) => state.phase)
  const marker = useMigrationStore((state) => state.marker)
  const totals = useMigrationStore((state) => state.totals)
  const error = useMigrationStore((state) => state.error)
  const lastRunTrigger = useMigrationStore((state) => state.lastRunTrigger)
  const checkStatus = useMigrationStore((state) => state.checkStatus)
  const runMigration = useMigrationStore((state) => state.runMigration)

  useEffect(() => {
    if (useMigrationStore.getState().phase !== 'running') void checkStatus().catch(() => {})
  }, [checkStatus])

  const running = phase === 'running'
  const checking = phase === 'checking'
  const completed = phase === 'completed'
  const status = {
    idle: 'migrate.d1.status_pending',
    checking: 'dashboard.loading',
    running: 'migrate.d1.running',
    completed: lastRunTrigger === 'manual' ? 'migrate.d1.success' : 'migrate.d1.status_completed',
    error: 'migrate.d1.failed',
  }[phase]
  const markerDate =
    completed && marker
      ? new Intl.DateTimeFormat(getFormatLocale(i18n.language), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(marker.completedAt))
      : ''

  return (
    <Card id="migrate-d1" tabIndex={-1} className="min-w-0 scroll-mt-4">
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.d1.title')}</h2>
        </CardTitle>
        <CardDescription>{t('migrate.d1.description')}</CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <Alert variant={error ? 'destructive' : 'default'}>
          {completed ? (
            <CheckCircle2 aria-hidden="true" className="size-4 text-foreground" />
          ) : running || checking ? (
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          ) : (
            <AlertCircle aria-hidden="true" className="size-4 text-muted-foreground" />
          )}
          <AlertTitle>{t('migrate.d1.status_title')}</AlertTitle>
          <AlertDescription>
            <p>{t(status)}</p>
            {error ? <p className="wrap-anywhere">{error}</p> : null}
            {markerDate ? (
              <p className="text-xs">{t('migrate.d1.completed_at', { date: markerDate })}</p>
            ) : null}
          </AlertDescription>
        </Alert>

        {running || totals.scanned > 0 ? (
          <div className="space-y-3">
            {running ? (
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full w-1/3 rounded-full bg-primary motion-safe:animate-pulse" />
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-2 text-sm tabular-nums sm:grid-cols-3">
              <span>
                {t('migrate.d1.scanned')}: {totals.scanned}
              </span>
              <span>
                {t('migrate.d1.inserted')}: {totals.inserted}
              </span>
              <span>
                {t('migrate.d1.skipped')}: {totals.skipped}
              </span>
              <span>
                {t('migrate.d1.expired')}: {totals.expired}
              </span>
              <span>
                {t('migrate.d1.failed_count')}: {totals.failed}
              </span>
            </div>
          </div>
        ) : null}

        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={running || checking}
          onClick={() => {
            void runMigration({ force: true, trigger: 'manual' })
          }}
        >
          {running ? (
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" className="size-4" />
          )}
          {t(running ? 'migrate.d1.running' : 'migrate.d1.run_again')}
        </Button>
      </CardContent>
    </Card>
  )
}
