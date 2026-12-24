import { ArrowLeft, PanelRight, RefreshCw, Settings } from 'lucide-react'
import { useCallback } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ExtensionHeader } from '~/components/ExtensionHeader'
import { ExtensionShell } from '~/components/ExtensionShell'
import { InstanceForm } from '~/components/InstanceForm'
import { PermissionCard } from '~/components/PermissionCard'
import { QuickShortenForm } from '~/components/QuickShortenForm'
import { ShortLinkResultCard } from '~/components/ShortLinkResultCard'
import { useExtensionStorage } from '~/hooks/useExtensionStorage'
import { useI18n } from '~/hooks/useI18n'
import { usePopupSession } from '~/hooks/usePopupSession'
import { openSidePanelForCurrentWindow } from '~/lib/messages'
import { buildShortUrl } from '~/lib/url'

export function PopupApp() {
  const { ready, instances, activeInstance, preferences } = useExtensionStorage()
  const { locale, t } = useI18n(preferences.locale)
  const session = usePopupSession(ready, activeInstance, t)

  const openOptions = useCallback(() => {
    void browser.runtime.openOptionsPage()
  }, [])

  const handleOpenSidePanel = useCallback(async () => {
    await openSidePanelForCurrentWindow()
    window.close()
  }, [])

  function renderBody() {
    const { view } = session

    switch (view.kind) {
      case 'loading':
        return (
          <div className="flex flex-col gap-3" aria-busy="true">
            <div className="flex flex-col gap-1">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="flex flex-col gap-1">
              <Skeleton className="h-5 w-16" />
              <div className="flex gap-2">
                <Skeleton className="h-9 flex-1" />
                <Skeleton className="size-9" />
                <Skeleton className="size-9" />
              </div>
            </div>
            <div className="flex h-6 items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="size-4" />
            </div>
            <Skeleton className="h-9 w-full" />
          </div>
        )

      case 'unconfigured':
        return (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h1 className="font-heading text-sm font-semibold text-balance">
                {t('popup.unconfigured.title')}
              </h1>
              <p className="text-xs text-pretty text-muted-foreground">
                {t('popup.unconfigured.desc')}
              </p>
            </div>
            <InstanceForm compact t={t} onSaved={session.retry} />
          </div>
        )

      case 'needs_permission':
        return (
          <PermissionCard
            origin={view.origin}
            t={t}
            onGrant={() => {
              void session.grantPermission(view.origin)
            }}
          />
        )

      case 'error':
        return (
          <div className="flex flex-col gap-3">
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{view.message}</AlertDescription>
            </Alert>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={session.retry}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                {t('common.retry')}
              </Button>
              {view.isAuthError ? (
                <Button type="button" size="sm" className="flex-1" onClick={openOptions}>
                  {t('common.settings')}
                </Button>
              ) : null}
            </div>
          </div>
        )

      case 'existing': {
        if (!activeInstance) return null
        if (view.creatingAnother) {
          return (
            <div className="flex flex-col gap-3">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="self-start px-1 text-muted-foreground"
                onClick={() => session.setCreatingAnother(false)}
              >
                <ArrowLeft className="size-3" aria-hidden="true" />
                {t('popup.existing.back')}
              </Button>
              <QuickShortenForm
                instance={activeInstance}
                initialUrl={view.tabUrl}
                initialTitle={view.tabTitle}
                autoCopy={preferences.autoCopyOnCreate}
                t={t}
                onCreated={session.markCreated}
              />
            </div>
          )
        }

        const activeMatch =
          view.matches.find((item) => item.slug === view.selectedSlug) ?? view.matches[0]!
        const shortUrl = buildShortUrl(
          activeInstance.origin,
          activeMatch.slug,
          view.activeLink?.domain ?? activeMatch.domain,
        )
        return (
          <ShortLinkResultCard
            mode="existing"
            instance={activeInstance}
            slug={activeMatch.slug}
            shortUrl={shortUrl}
            targetUrl={view.activeLink?.url ?? activeMatch.url}
            link={view.activeLink}
            comment={activeMatch.comment}
            tags={activeMatch.tags}
            matches={view.matches}
            onSelectSlug={session.selectExistingSlug}
            onUpdated={session.updateLink}
            onCreateAnother={() => session.setCreatingAnother(true)}
            locale={locale}
            t={t}
          />
        )
      }

      case 'ready':
        if (!activeInstance) return null
        return (
          <div className="flex flex-col gap-3">
            {view.tabUrl === null ? (
              <p className="rounded-md bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">
                {t('popup.unsupported_tab')}
              </p>
            ) : null}
            <QuickShortenForm
              instance={activeInstance}
              initialUrl={view.tabUrl ?? ''}
              initialTitle={view.tabTitle}
              autoCopy={preferences.autoCopyOnCreate}
              t={t}
              onCreated={session.markCreated}
            />
          </div>
        )

      case 'created':
        if (!activeInstance) return null
        return (
          <ShortLinkResultCard
            mode="created"
            instance={activeInstance}
            slug={view.link.slug}
            shortUrl={view.shortUrl}
            targetUrl={view.link.url}
            link={view.link}
            copiedOnCreate={view.copied}
            onUpdated={session.updateLink}
            onCreateAnother={session.resetToReady}
            locale={locale}
            t={t}
          />
        )
    }
  }

  return (
    <ExtensionShell preferences={preferences}>
      <div className="flex flex-col overflow-hidden rounded-xl bg-background text-foreground">
        <ExtensionHeader
          title={t('app.name')}
          instances={instances}
          activeInstance={activeInstance}
          t={t}
          onOpenSettings={openOptions}
          actions={
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('popup.open_sidepanel')}
                      onClick={() => {
                        void handleOpenSidePanel()
                      }}
                    />
                  }
                >
                  <PanelRight className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>{t('popup.open_sidepanel')}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('popup.open_settings')}
                      onClick={openOptions}
                    />
                  }
                >
                  <Settings className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>{t('popup.open_settings')}</TooltipContent>
              </Tooltip>
            </>
          }
        />
        <main className="flex flex-1 flex-col p-3">{renderBody()}</main>
      </div>
    </ExtensionShell>
  )
}
