import { createFileRoute, Outlet, redirect, useLocation } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardHeaderActionsProvider } from '@/components/dashboard/DashboardHeaderActions'
import { LinksSearchDialog } from '@/components/dashboard/links/SearchDialog'
import { PageBreadcrumb } from '@/components/dashboard/PageBreadcrumb'
import { AppSidebar } from '@/components/dashboard/sidebar/AppSidebar'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { useDashboardRoute } from '@/hooks/use-dashboard-route'
import { parseSearchStringToQuery } from '@/hooks/use-dashboard-route-state'
import { useMediaQuery } from '@/hooks/use-media-query'
import { apiFetch } from '@/lib/api'
import { parseDashboardSlug } from '@/lib/dashboard-query'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import type { VerifyResponse } from '@/types'

export const Route = createFileRoute('/dashboard')({
  ssr: false,
  head: () => ({
    meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  }),
  beforeLoad: async ({ location }) => {
    if (typeof window === 'undefined') return

    void useRuntimeConfigStore.getState().loadConfig()
    const isLoginPath = location.pathname === '/dashboard/login'
    const authStore = useAuthStore.getState()

    try {
      const response = await apiFetch<VerifyResponse>('/api/verify', { skipAuthRedirect: true })
      authStore.setAuthSession(response)
      if (isLoginPath) throw redirect({ to: '/dashboard/links' })
    } catch (error) {
      if (error && typeof error === 'object' && 'isRedirect' in error) throw error
      authStore.clearAuthSession()
      if (!isLoginPath) throw redirect({ to: '/dashboard/login' })
    }
  },
  component: DashboardLayout,
})

function DashboardLayout() {
  const { t } = useTranslation()
  const { pathname, searchStr } = useLocation()
  const wide = useMediaQuery('(min-width: 1280px)')
  const [sidebarPreference, setSidebarPreference] = useState<
    Partial<Record<'wide' | 'compact', boolean>>
  >({})
  const layout = wide ? 'wide' : 'compact'
  const { currentPage, pageTitle } = useDashboardRoute()
  const [headerActionsEl, setHeaderActionsEl] = useState<HTMLDivElement | null>(null)
  const detailSlug =
    currentPage === 'link' ? parseDashboardSlug(parseSearchStringToQuery(searchStr).slug) : ''

  if (pathname === '/dashboard/login') return <Outlet />

  return (
    <SidebarProvider
      open={sidebarPreference[layout] ?? wide}
      onOpenChange={(open) => setSidebarPreference((prev) => ({ ...prev, [layout]: open }))}
    >
      <a
        href="#dashboard-main"
        className="fixed start-4 top-4 z-50 -translate-y-24 rounded-md bg-background px-4 py-2 text-sm font-medium shadow-lg focus:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t('layouts.links.skip_to_content')}
      </a>
      <AppSidebar />
      <SidebarInset className="max-h-svh overflow-hidden md:max-h-[calc(100svh-1rem)] md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0 md:peer-data-[variant=inset]:rtl:mr-0 md:peer-data-[variant=inset]:rtl:ml-2 md:peer-data-[variant=inset]:peer-data-[state=collapsed]:rtl:ml-2">
        <div className="flex h-full flex-col">
          <header className="z-20 flex shrink-0 flex-col gap-2 border-b bg-background p-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:h-16 sm:flex-row sm:items-center sm:gap-2 sm:py-0">
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              <SidebarTrigger className="-ms-1" />
              <Separator orientation="vertical" className="me-2 h-4 data-vertical:self-center" />
              <PageBreadcrumb
                title={detailSlug || t(pageTitle ?? 'dashboard.title')}
                parent={detailSlug ? { label: t('nav.links'), to: '/dashboard/links' } : undefined}
              />
            </div>

            <div
              ref={setHeaderActionsEl}
              className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto sm:flex-1 sm:flex-nowrap sm:justify-end"
            />
          </header>

          <div
            id="dashboard-main"
            tabIndex={-1}
            className="flex-1 [scrollbar-gutter:stable] overflow-x-hidden overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <DashboardHeaderActionsProvider target={headerActionsEl}>
              <Outlet />
            </DashboardHeaderActionsProvider>
            {pathname !== '/dashboard/links' ? <LinksSearchDialog headless /> : null}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
