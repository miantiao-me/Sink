import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { MigrateAccessExportForm } from './AccessExportForm'

export function MigrateAccessExport() {
  const { t } = useTranslation()

  return (
    <Card className="h-fit">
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
