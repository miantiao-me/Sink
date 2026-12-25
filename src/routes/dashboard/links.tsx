import { createFileRoute, Link } from '@tanstack/react-router'
import { AlertCircle, Database, LoaderCircle } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardHeaderActions } from '@/components/dashboard/DashboardHeaderActions'
import { LinkEditorModal } from '@/components/dashboard/links/editor/LinkEditorModal'
import { LinksFilters } from '@/components/dashboard/links/LinksFilters'
import { LinksList, LinksListSkeleton } from '@/components/dashboard/links/LinksList'
import { LinksSearchDialog } from '@/components/dashboard/links/SearchDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { useDashboardLinksRouteState } from '@/hooks/use-dashboard-route-state'
import { useAuthStore } from '@/stores/useAuthStore'
import { useLinksStore } from '@/stores/useLinksStore'
import { useMigrationStore } from '@/stores/useMigrationStore'

export const Route = createFileRoute('/dashboard/links')({
  ssr: false,
  component: LinksPage,
})

function LinksPage() {
  const { t } = useTranslation()
  const isAdmin = useAuthStore((state) => state.isAdmin)
  const status = useLinksStore((state) => state.status)
  const setStatus = useLinksStore((state) => state.setStatus)
  const migrationPhase = useMigrationStore((state) => state.phase)
  const migrationError = useMigrationStore((state) => state.error)
  const scanned = useMigrationStore((state) => state.totals.scanned)
  const autoMigrate = useMigrationStore((state) => state.autoMigrate)

  useDashboardLinksRouteState()

  useEffect(() => {
    void autoMigrate()
  }, [autoMigrate])

  if (migrationPhase === 'running' || migrationPhase === 'error') {
    return (
      <section className="flex h-full items-center justify-center px-4">
        {migrationError ? (
          <div role="alert" className="flex max-w-md flex-col items-center gap-4 text-center">
            <AlertCircle className="size-10 text-destructive" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-semibold">{t('links.migration_gate.failed_title')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('links.migration_gate.failed_description')}
              </p>
              <p className="text-xs break-words text-destructive">{migrationError}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  void autoMigrate()
                }}
              >
                {t('links.migration_gate.retry')}
              </Button>
              {isAdmin ? (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link to="/dashboard/migrate" search={{ tab: 'd1' }} />}
                >
                  {t('links.migration_gate.open_migration')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <output aria-live="polite" className="flex flex-col items-center gap-3 text-center">
            <div className="relative">
              <Database className="size-10 text-muted-foreground" aria-hidden="true" />
              <LoaderCircle
                className="absolute -right-3 -bottom-2 size-5 motion-safe:animate-spin"
                aria-hidden="true"
              />
            </div>
            <p className="font-medium">{t('links.migration_gate.loading')}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {t('links.migration_gate.scanned', { count: scanned })}
            </p>
          </output>
        )}
      </section>
    )
  }

  const ready = migrationPhase === 'completed'
  return (
    <Tabs
      value={status}
      onValueChange={(nextStatus) => {
        if (nextStatus === 'active' || nextStatus === 'expired') setStatus(nextStatus)
      }}
    >
      <div className="space-y-6">
        <h1 className="sr-only">{t('links.group_title')}</h1>
        <DashboardHeaderActions>
          {ready ? (
            <>
              <LinksSearchDialog />
              <LinkEditorModal />
            </>
          ) : (
            <>
              <Skeleton className="h-9 flex-1 sm:w-32 sm:flex-none md:w-48" />
              <Skeleton className="h-9 w-24" />
            </>
          )}
        </DashboardHeaderActions>

        <LinksFilters enabled={ready} />
        <TabsContent value={status}>{ready ? <LinksList /> : <LinksListSkeleton />}</TabsContent>
      </div>
    </Tabs>
  )
}
