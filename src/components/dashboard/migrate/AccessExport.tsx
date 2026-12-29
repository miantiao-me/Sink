import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { MigrateAccessExportForm } from './AccessExportForm'

export function MigrateAccessExport() {
  const { t } = useTranslation()

  return (
    <Card id="migrate-access-export" tabIndex={-1} className="min-w-0 scroll-mt-4">
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.access_export.title')}</h2>
        </CardTitle>
        <CardDescription>{t('migrate.access_export.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <MigrateAccessExportForm />
      </CardContent>
    </Card>
  )
}
