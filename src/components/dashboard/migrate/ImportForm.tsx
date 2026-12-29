import { AlertCircle, CheckCircle, Download, SkipForward, Upload, XCircle } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { useLinkImport } from '@/hooks/use-link-import'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

export function MigrateImportForm() {
  const { t } = useTranslation()
  const previewMode = useRuntimeConfigStore((state) => state.config.previewMode)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const {
    state,
    handleFile,
    importLinks,
    downloadSuccessItems,
    downloadSkippedItems,
    downloadFailedItems,
    reset,
  } = useLinkImport()

  const resetForm = () => {
    reset()
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <Card id="migrate-links-import" tabIndex={-1} className="min-w-0 scroll-mt-4">
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.import.title')}</h2>
        </CardTitle>
        <CardDescription>
          {state.phase === 'idle' ? (
            <label htmlFor="links-import-file">{t('migrate.import.dropzone')}</label>
          ) : (
            t('migrate.import.description')
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.phase === 'idle' ? (
          <div>
            <Input
              id="links-import-file"
              ref={fileInputRef}
              name="links-import-file"
              type="file"
              accept=".json"
              className="cursor-pointer"
              disabled={previewMode}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void handleFile(file)
              }}
            />
            {previewMode ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {t('migrate.import.preview_mode_tip')}
              </p>
            ) : null}
          </div>
        ) : null}

        {state.phase === 'parse-error' ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>{state.error}</AlertTitle>
            <AlertDescription>
              {state.validationErrors.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {state.validationErrors.map((error, index) => (
                    <p key={index} className="font-mono text-sm wrap-anywhere">
                      {error}
                    </p>
                  ))}
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={resetForm}
              >
                {t('common.try_again')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {state.phase === 'ready' || state.phase === 'importing' ? (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium wrap-anywhere">{state.file.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {t('migrate.import.links_found', { count: state.data.links.length })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('migrate.import.import_more')}
                  disabled={state.phase === 'importing'}
                  onClick={resetForm}
                >
                  <XCircle aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </div>

            {state.phase === 'importing' ? (
              <output aria-live="polite" className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>{t('migrate.import.importing')}</span>
                  <span className="tabular-nums">{state.progress}%</span>
                </div>
                <Progress
                  value={state.progress}
                  aria-label={t('migrate.import.importing')}
                  aria-valuetext={`${state.progress}%`}
                />
              </output>
            ) : (
              <Button
                type="button"
                onClick={() => {
                  void importLinks()
                }}
              >
                <Upload aria-hidden="true" className="size-4" />
                {t('migrate.import.button')}
              </Button>
            )}
          </div>
        ) : null}

        {state.phase === 'complete' ? (
          <div className="space-y-4">
            <Alert>
              <AlertTitle>{t('migrate.import.result.title')}</AlertTitle>
              <AlertDescription>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle aria-hidden="true" className="size-4" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.success')}: {state.result.success}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <SkipForward aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.skipped')}: {state.result.skipped}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-destructive">
                    <XCircle aria-hidden="true" className="size-4 text-destructive" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.failed')}: {state.result.failed}
                    </span>
                  </div>
                </div>
              </AlertDescription>
            </Alert>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={resetForm}>
                {t('migrate.import.import_more')}
              </Button>
              {state.result.success > 0 ? (
                <Button type="button" className="tabular-nums" onClick={downloadSuccessItems}>
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_success', { count: state.result.success })}
                </Button>
              ) : null}
              {state.result.skipped > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="tabular-nums"
                  onClick={downloadSkippedItems}
                >
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_skipped', { count: state.result.skipped })}
                </Button>
              ) : null}
              {state.result.failed > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="tabular-nums"
                  onClick={downloadFailedItems}
                >
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_failed', { count: state.result.failed })}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
