import { CloudUpload, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { apiFetch, getApiErrorMessage } from '@/lib/api'

export function MigrateBackup() {
  const { t } = useTranslation()
  const [isBackingUp, setIsBackingUp] = useState(false)

  const handleBackup = async () => {
    setIsBackingUp(true)
    try {
      await apiFetch('/api/backup', { method: 'POST' })
      toast.success(t('migrate.backup.success'))
    } catch (error) {
      toast.error(t('migrate.backup.failed'), {
        description: getApiErrorMessage(error),
      })
    } finally {
      setIsBackingUp(false)
    }
  }

  return (
    <Card id="migrate-backup" tabIndex={-1} className="min-w-0 scroll-mt-4">
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.backup.title')}</h2>
        </CardTitle>
        <CardDescription>{t('migrate.backup.description')}</CardDescription>
      </CardHeader>
      <CardContent className="items-start">
        <Button
          type="button"
          disabled={isBackingUp}
          aria-busy={isBackingUp}
          onClick={() => {
            void handleBackup()
          }}
        >
          {isBackingUp ? (
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          ) : (
            <CloudUpload aria-hidden="true" className="size-4" />
          )}
          {t(isBackingUp ? 'migrate.backup.backing_up' : 'migrate.backup.button')}
        </Button>
      </CardContent>
    </Card>
  )
}
