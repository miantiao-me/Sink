import { AlertCircle, CheckCircle2, Database, Loader, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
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
  const checkStatus = useMigrationStore((state) => state.checkStatus)
  const runMigration = useMigrationStore((state) => state.runMigration)

  const [manualRunStarted, setManualRunStarted] = useState(false)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    void checkStatus().finally(() => setChecked(true))
  }, [checkStatus])

  const running = phase === 'running'
  const completed = phase === 'completed'
  const markerDate = marker
    ? new Intl.DateTimeFormat(getFormatLocale(i18n.language), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(marker.completedAt))
    : ''

  return (
    <Card className="h-fit">
      <CardHeader>
        <div className="flex items-start gap-3">
          <Database aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="space-y-1">
            <CardTitle>
              <h2>{t('migrate.d1.title')}</h2>
            </CardTitle>
            <CardDescription>{t('migrate.d1.description')}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          {completed && !running ? (
            <CheckCircle2 aria-hidden="true" className="size-4 text-foreground" />
          ) : running ? (
            <Loader aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          ) : (
            <AlertCircle aria-hidden="true" className="size-4 text-muted-foreground" />
          )}
          <AlertTitle>{t('migrate.d1.status_title')}</AlertTitle>
          <AlertDescription>
            <p>
              {t(
                running
                  ? 'migrate.d1.running'
                  : completed
                    ? 'migrate.d1.status_completed'
                    : 'migrate.d1.status_pending',
              )}
            </p>
            {markerDate ? (
              <p className="text-xs">{t('migrate.d1.completed_at', { date: markerDate })}</p>
            ) : checked && !running ? (
              <p className="text-xs">{t('migrate.d1.no_marker')}</p>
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

        {error ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>{t('migrate.d1.failed')}</AlertTitle>
            <AlertDescription className="break-words">{error}</AlertDescription>
          </Alert>
        ) : manualRunStarted && completed && !running ? (
          <Alert>
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>{t('migrate.d1.success')}</AlertTitle>
          </Alert>
        ) : null}

        <Button
          type="button"
          variant="outline"
          disabled={running}
          onClick={() => {
            setManualRunStarted(true)
            void runMigration({ force: true })
          }}
        >
          {running ? (
            <Loader aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" className="size-4" />
          )}
          {t(running ? 'migrate.d1.running' : 'migrate.d1.run_again')}
        </Button>
      </CardContent>
    </Card>
  )
}
