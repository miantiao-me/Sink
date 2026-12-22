import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { MigrateAccessExport } from '@/components/dashboard/migrate/AccessExport'
import { MigrateBackup } from '@/components/dashboard/migrate/Backup'
import { MigrateD1 } from '@/components/dashboard/migrate/D1'
import { MigrateExport } from '@/components/dashboard/migrate/Export'
import { MigrateImportForm } from '@/components/dashboard/migrate/ImportForm'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { parseSearchStringToQuery } from '@/hooks/use-dashboard-route-state'
import { useAuthStore } from '@/stores/useAuthStore'

const USER_MIGRATE_TABS = ['links-export', 'links-import', 'access-export'] as const
const ADMIN_MIGRATE_TABS = ['backup', 'd1'] as const
const MIGRATE_TABS = [...USER_MIGRATE_TABS, ...ADMIN_MIGRATE_TABS] as const
type MigrateTab = (typeof MIGRATE_TABS)[number]
const DEFAULT_TAB: MigrateTab = 'links-export'

export const Route = createFileRoute('/dashboard/migrate')({
  ssr: false,
  component: MigratePage,
})

function MigratePage() {
  const { t } = useTranslation()
  const isAdmin = useAuthStore((state) => state.isAdmin)
  const { searchStr } = useLocation()
  const navigate = useNavigate()

  const rawTab = useMemo(() => {
    const value = parseSearchStringToQuery(searchStr).tab
    return Array.isArray(value) ? value[0] : value
  }, [searchStr])

  const allowedTabs: readonly string[] = isAdmin ? MIGRATE_TABS : USER_MIGRATE_TABS
  const activeTab: MigrateTab =
    typeof rawTab === 'string' && allowedTabs.includes(rawTab)
      ? (rawTab as MigrateTab)
      : DEFAULT_TAB

  useEffect(() => {
    const isCanonical = activeTab === DEFAULT_TAB ? rawTab === undefined : rawTab === activeTab
    if (isCanonical) return
    void navigate({
      to: '/dashboard/migrate',
      search: activeTab === DEFAULT_TAB ? {} : { tab: activeTab },
      replace: true,
    })
  }, [activeTab, rawTab, navigate])

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{t('nav.migrate')}</h1>

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          if (typeof next !== 'string' || !allowedTabs.includes(next)) return
          const nextTab = next as MigrateTab
          void navigate({
            to: '/dashboard/migrate',
            search: nextTab === DEFAULT_TAB ? {} : { tab: nextTab },
          })
        }}
        className="min-w-0"
      >
        <div className="max-w-full overflow-x-auto p-1">
          <TabsList className="min-w-max">
            <TabsTrigger value="links-export">{t('migrate.export.title')}</TabsTrigger>
            <TabsTrigger value="links-import">{t('migrate.import.title')}</TabsTrigger>
            <TabsTrigger value="access-export">{t('migrate.access_export.title')}</TabsTrigger>
            {isAdmin ? <TabsTrigger value="backup">{t('migrate.backup.title')}</TabsTrigger> : null}
            {isAdmin ? <TabsTrigger value="d1">{t('migrate.d1.title')}</TabsTrigger> : null}
          </TabsList>
        </div>

        <TabsContent value="links-export">
          <MigrateExport />
        </TabsContent>
        <TabsContent value="links-import">
          <MigrateImportForm />
        </TabsContent>
        <TabsContent value="access-export">
          <MigrateAccessExport />
        </TabsContent>
        {isAdmin ? (
          <>
            <TabsContent value="backup">
              <MigrateBackup />
            </TabsContent>
            <TabsContent value="d1">
              <MigrateD1 />
            </TabsContent>
          </>
        ) : null}
      </Tabs>
    </div>
  )
}
