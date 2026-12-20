import { AlertCircle, CheckCircle, Download, SkipForward, Upload, XCircle } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { useLinkImport } from '@/hooks/use-link-import'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

export function MigrateImportForm() {
  const { t } = useTranslation()
  const previewMode = useRuntimeConfigStore((state) => state.config.previewMode)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const {
    selectedFile,
    parsedData,
    parseError,
    validationErrors,
    isImporting,
    importProgress,
    importResult,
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
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.import.title')}</h2>
        </CardTitle>
        <CardDescription>{t('migrate.import.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!parsedData && !parseError && !importResult ? (
          <div>
            <FieldLabel htmlFor="links-import-file" className="mb-2">
              {t('migrate.import.dropzone')}
            </FieldLabel>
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

        {parseError ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>{parseError}</AlertTitle>
            <AlertDescription>
              {validationErrors.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {validationErrors.map((error, index) => (
                    <p key={index} className="font-mono text-sm">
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
                disabled={isImporting}
                onClick={resetForm}
              >
                {t('common.try_again')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {parsedData && !importResult ? (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{selectedFile?.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {t('migrate.import.links_found', { count: parsedData.links.length })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('migrate.import.import_more')}
                  disabled={isImporting}
                  onClick={resetForm}
                >
                  <XCircle aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </div>

            {isImporting ? (
              <output aria-live="polite" className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>{t('migrate.import.importing')}</span>
                  <span className="tabular-nums">{importProgress}%</span>
                </div>
                <Progress
                  value={importProgress}
                  aria-label={t('migrate.import.importing')}
                  aria-valuetext={`${importProgress}%`}
                />
              </output>
            ) : (
              <Button
                type="button"
                className="w-full"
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

        {importResult ? (
          <div className="space-y-4">
            <Alert>
              <AlertTitle>{t('migrate.import.result.title')}</AlertTitle>
              <AlertDescription>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle aria-hidden="true" className="size-4" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.success')}: {importResult.success}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <SkipForward aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.skipped')}: {importResult.skipped}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-destructive">
                    <XCircle aria-hidden="true" className="size-4 text-destructive" />
                    <span className="tabular-nums">
                      {t('migrate.import.result.failed')}: {importResult.failed}
                    </span>
                  </div>
                </div>
              </AlertDescription>
            </Alert>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={isImporting} onClick={resetForm}>
                {t('migrate.import.import_more')}
              </Button>
              {importResult.success > 0 ? (
                <Button type="button" className="tabular-nums" onClick={downloadSuccessItems}>
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_success', { count: importResult.success })}
                </Button>
              ) : null}
              {importResult.skipped > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="tabular-nums"
                  onClick={downloadSkippedItems}
                >
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_skipped', { count: importResult.skipped })}
                </Button>
              ) : null}
              {importResult.failed > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="tabular-nums"
                  onClick={downloadFailedItems}
                >
                  <Download aria-hidden="true" className="size-4" />
                  {t('migrate.import.download_failed', { count: importResult.failed })}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
