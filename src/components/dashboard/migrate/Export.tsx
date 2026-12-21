import { Download, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { createExportFilename } from '#shared/utils/export-file'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { apiFetch } from '@/lib/api'
import { saveAsJson } from '@/lib/file'
import type { Link } from '@/types'

interface ExportResponse {
  version: string
  exportedAt: string
  count: number
  links: Link[]
  cursor?: string
  list_complete: boolean
}

const EXPORT_OPTIONS = [
  { status: 'all', labelKey: 'migrate.export.button', variant: 'default' },
  { status: 'active', labelKey: 'migrate.export.button_active', variant: 'secondary' },
  { status: 'expired', labelKey: 'migrate.export.button_expired', variant: 'secondary' },
] as const

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function MigrateExport() {
  const { t } = useTranslation()
  const [exportingStatus, setExportingStatus] = useState<'all' | 'active' | 'expired' | null>(null)
  const [exportedCount, setExportedCount] = useState(0)

  const handleExport = async (status: 'all' | 'active' | 'expired') => {
    setExportingStatus(status)
    setExportedCount(0)

    try {
      const allLinks: Link[] = []
      let cursor: string | undefined
      let listComplete = false

      while (!listComplete) {
        const params = new URLSearchParams({ status })
        if (cursor) params.set('cursor', cursor)
        const data = await apiFetch<ExportResponse>(`/api/link/export?${params.toString()}`)

        allLinks.push(...data.links)
        setExportedCount(allLinks.length)
        listComplete = data.list_complete
        cursor = data.cursor

        if (!listComplete) await sleep(1000)
      }

      saveAsJson(
        {
          version: '1.0',
          exportedAt: new Date().toISOString(),
          count: allLinks.length,
          links: allLinks,
        },
        createExportFilename('sink-links', 'json'),
      )

      toast.success(t('migrate.export.success'))
    } catch (error) {
      toast.error(t('migrate.export.failed'), {
        description: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setExportingStatus(null)
      setExportedCount(0)
    }
  }

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>
          <h2>{t('migrate.export.title')}</h2>
        </CardTitle>
        <CardDescription>{t('migrate.export.description')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {EXPORT_OPTIONS.map((option) => {
          const isCurrent = exportingStatus === option.status
          return (
            <Button
              key={option.status}
              type="button"
              variant={option.variant}
              className="tabular-nums"
              disabled={exportingStatus !== null}
              aria-busy={isCurrent}
              onClick={() => {
                void handleExport(option.status)
              }}
            >
              {isCurrent ? (
                <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
              ) : (
                <Download aria-hidden="true" className="size-4" />
              )}
              {isCurrent && exportedCount > 0
                ? `${exportedCount} ${t('migrate.export.total_links')}…`
                : t(option.labelKey)}
            </Button>
          )
        })}
      </CardContent>
    </Card>
  )
}
