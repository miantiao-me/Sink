import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { MigrateAccessExport } from '@/components/dashboard/migrate/AccessExport'
import { MigrateBackup } from '@/components/dashboard/migrate/Backup'
import { MigrateD1 } from '@/components/dashboard/migrate/D1'
import { MigrateExport } from '@/components/dashboard/migrate/Export'
import { MigrateImportForm } from '@/components/dashboard/migrate/ImportForm'
import { parseSearchStringToQuery } from '@/hooks/use-dashboard-route-state'
import { useAuthStore } from '@/stores/useAuthStore'

export const Route = createFileRoute('/dashboard/migrate')({
  ssr: false,
  component: MigratePage,
})

function MigratePage() {
  const { t } = useTranslation()
  const isAdmin = useAuthStore((state) => state.isAdmin)
  const { searchStr } = useLocation()
  const navigate = useNavigate()

  const tab = parseSearchStringToQuery(searchStr).tab
  const target = Array.isArray(tab) ? tab[0] : tab

  useEffect(() => {
    if (!target) return
    const card = document.getElementById('migrate-' + target)
    if (!card) {
      void navigate({ to: '/dashboard/migrate', search: {}, replace: true })
      return
    }
    // Keep links to the former tabs working after the router restores scroll.
    const frame = requestAnimationFrame(() => {
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [target, navigate])

  return (
    <div className="@container">
      <h1 className="sr-only">{t('nav.migrate')}</h1>
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2">
        <MigrateExport />
        <MigrateImportForm />
        <div className={isAdmin ? undefined : '@4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1'}>
          <MigrateAccessExport />
        </div>
        {isAdmin ? (
          <div className="grid min-w-0 gap-4">
            <MigrateBackup />
            <MigrateD1 />
          </div>
        ) : null}
      </div>
    </div>
  )
}
