import { ChevronDown, ExternalLink, LoaderCircle, RefreshCw, Settings } from 'lucide-react'
import { useCallback, useState } from 'react'

import { toast } from '#shared/utils/browser-toast'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { ConfirmDeleteDialog } from '~/components/ConfirmDeleteDialog'
import { EditLinkDialog } from '~/components/EditLinkDialog'
import { ExtensionHeader } from '~/components/ExtensionHeader'
import { ExtensionShell } from '~/components/ExtensionShell'
import { InstanceForm } from '~/components/InstanceForm'
import { LinkStatsCard, OverviewSkeleton } from '~/components/LinkStatsCard'
import { PermissionCard } from '~/components/PermissionCard'
import { SidePanelFilters } from '~/components/SidePanelFilters'
import { SidePanelLinkItem } from '~/components/SidePanelLinkItem'
import { useExtensionStorage } from '~/hooks/useExtensionStorage'
import { useI18n } from '~/hooks/useI18n'
import { useOriginPermission } from '~/hooks/useOriginPermission'
import { useSidePanelLinks } from '~/hooks/useSidePanelLinks'
import { formatSinkError } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import type { InstanceProfile } from '~/lib/storage'
import { buildDashboardHomeUrl } from '~/lib/url'

function SidePanelWorkspace({
  instance,
  locale,
  t,
}: {
  instance: InstanceProfile
  locale: string
  t: Translator
}) {
  const data = useSidePanelLinks(instance, t)
  const [initialNow] = useState(() => Date.now())
  const nowMs = data.dataUpdatedAt || initialNow
  const [overviewOpen, setOverviewOpen] = useState(true)
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'delete'; slug: string } | null>(null)
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null)
  }

  async function handleConfirmDelete(): Promise<void> {
    if (dialog?.kind !== 'delete') return
    await data.removeLink(dialog.slug)
    if (expandedSlug === dialog.slug) setExpandedSlug(null)
  }

  function renderList() {
    if (data.isLoading) {
      return <LinkListSkeleton />
    }
    if (data.error && !data.items.length) return null

    if (data.items.length === 0) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border p-8 text-center">
          <p className="text-sm font-medium text-foreground">{t('sidepanel.empty.title')}</p>
          <p className="max-w-[240px] text-xs text-pretty text-muted-foreground">
            {t('sidepanel.empty.desc')}
          </p>
        </div>
      )
    }

    return (
      <div>
        <ul className="divide-y border-t">
          {data.items.map((item) => (
            <SidePanelLinkItem
              key={item.id ?? item.slug}
              instance={instance}
              item={item}
              visits={item.id ? data.visitsById.get(item.id) : undefined}
              nowMs={nowMs}
              expanded={expandedSlug === item.slug}
              onToggleExpand={() =>
                setExpandedSlug((prev) => (prev === item.slug ? null : item.slug))
              }
              onRequestEdit={(slug) => setDialog({ kind: 'edit', slug })}
              onRequestDelete={(slug) => setDialog({ kind: 'delete', slug })}
              locale={locale}
              t={t}
            />
          ))}
        </ul>
        {data.hasNextPage ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1 w-full"
            disabled={data.isFetchingNextPage}
            onClick={() => {
              void data.fetchNextPage()
            }}
          >
            {data.isFetchingNextPage ? (
              <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            ) : null}
            {t('common.load_more')}
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-3 p-3">
      <Collapsible open={overviewOpen} onOpenChange={setOverviewOpen}>
        <div className="flex items-center justify-between">
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="px-1 text-xs font-medium text-muted-foreground"
              />
            }
          >
            <span>{t('sidepanel.overview.title')}</span>
            <ChevronDown
              className={cn(
                'size-3.5 transition-transform duration-150',
                overviewOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            onClick={data.refresh}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
        <CollapsibleContent className="pt-2">
          <LinkStatsCard instance={instance} locale={locale} t={t} />
        </CollapsibleContent>
      </Collapsible>

      <SidePanelFilters
        searchText={data.searchText}
        onSearchChange={data.setSearchText}
        status={data.status}
        onStatusChange={data.setStatus}
        sort={data.sort}
        onSortChange={data.setSort}
        tag={data.tag}
        onTagChange={data.setTag}
        availableTags={data.availableTags}
        isSearching={data.isSearching}
        t={t}
      />

      {data.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-2 text-xs">
            <span>{formatSinkError(data.error, t)}</span>
            <Button type="button" variant="outline" size="xs" onClick={data.refresh}>
              {t('common.retry')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {renderList()}

      <EditLinkDialog
        open={dialog?.kind === 'edit'}
        instance={instance}
        slug={dialog?.kind === 'edit' ? dialog.slug : null}
        t={t}
        onOpenChange={closeDialog}
        onSaved={data.refresh}
      />

      <ConfirmDeleteDialog
        open={dialog?.kind === 'delete'}
        title={dialog?.kind === 'delete' ? t('sidepanel.delete.title', { slug: dialog.slug }) : ''}
        description={t('sidepanel.delete.desc')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('sidepanel.delete.confirm')}
        onOpenChange={closeDialog}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}

export function SidePanelApp() {
  const { ready, instances, activeInstance, preferences } = useExtensionStorage()
  const { locale, t } = useI18n(preferences.locale)
  const permission = useOriginPermission(activeInstance?.origin ?? null)

  const openOptions = useCallback(() => {
    void browser.runtime.openOptionsPage()
  }, [])

  function renderMain() {
    if (!ready || (activeInstance && permission.status === 'checking')) {
      return (
        <div className="flex flex-col gap-3 p-3" aria-busy="true">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="size-6" />
            </div>
            <OverviewSkeleton />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-full" />
            <div className="flex flex-col gap-2 min-[520px]:flex-row">
              <Skeleton className="h-7 w-full min-[520px]:w-44" />
              <div className="flex gap-2 min-[520px]:ml-auto">
                <Skeleton className="h-7 flex-1 min-[520px]:w-32 min-[520px]:flex-none" />
                <Skeleton className="h-7 flex-1 min-[520px]:w-32 min-[520px]:flex-none" />
              </div>
            </div>
          </div>
          <LinkListSkeleton />
        </div>
      )
    }

    if (!activeInstance) {
      return (
        <div className="p-3">
          <Card size="sm">
            <CardHeader>
              <CardTitle>{t('popup.unconfigured.title')}</CardTitle>
              <CardDescription className="text-xs">{t('popup.unconfigured.desc')}</CardDescription>
            </CardHeader>
            <CardContent>
              <InstanceForm compact t={t} />
            </CardContent>
          </Card>
        </div>
      )
    }

    if (permission.status === 'denied') {
      return (
        <div className="p-3">
          <PermissionCard
            origin={activeInstance.origin}
            t={t}
            onGrant={() => {
              void permission.grant().then((granted) => {
                if (!granted) {
                  toast.error(
                    t('options.form.permission_denied', { origin: activeInstance.origin }),
                  )
                }
              })
            }}
          />
        </div>
      )
    }

    return (
      <SidePanelWorkspace key={activeInstance.id} instance={activeInstance} locale={locale} t={t} />
    )
  }

  return (
    <ExtensionShell preferences={preferences}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ExtensionHeader
          sticky
          title={t('sidepanel.title')}
          instances={instances}
          activeInstance={activeInstance}
          t={t}
          onOpenSettings={openOptions}
          actions={
            <>
              {activeInstance ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.dashboard')}
                        onClick={() => {
                          void browser.tabs.create({
                            url: buildDashboardHomeUrl(activeInstance.origin),
                          })
                        }}
                      />
                    }
                  >
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent>{t('common.dashboard')}</TooltipContent>
                </Tooltip>
              ) : null}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('common.settings')}
                      onClick={openOptions}
                    />
                  }
                >
                  <Settings className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>{t('common.settings')}</TooltipContent>
              </Tooltip>
            </>
          }
        />
        {renderMain()}
      </div>
    </ExtensionShell>
  )
}

function LinkListSkeleton() {
  return (
    <div className="divide-y border-t" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 py-3">
          <div className="flex justify-between gap-2">
            <div className="flex flex-1 flex-col gap-1">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </div>
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((j) => (
                <Skeleton key={j} className="size-6" />
              ))}
            </div>
          </div>
          <div className="flex h-6 items-center justify-end gap-2">
            <Skeleton className="h-4 w-10" />
            <Skeleton className="h-4 w-14" />
          </div>
        </div>
      ))}
    </div>
  )
}
