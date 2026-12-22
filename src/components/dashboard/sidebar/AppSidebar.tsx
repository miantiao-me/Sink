import { useDirection } from '@base-ui/react/direction-provider'
import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { DASHBOARD_ROUTES, useDashboardRoute } from '@/hooks/use-dashboard-route'

import { NavMain } from './NavMain'
import { NavSecondary } from './NavSecondary'
import { NavUser } from './NavUser'

export interface SidebarNavItem {
  title: string
  url: string
  icon: LucideIcon
  isActive: boolean
}

export function AppSidebar() {
  const { t } = useTranslation()
  const { isActive } = useDashboardRoute()
  const direction = useDirection()

  const platformItems: SidebarNavItem[] = [
    {
      title: 'nav.links',
      url: '/dashboard/links',
      icon: DASHBOARD_ROUTES.links.icon,
      isActive: isActive('links'),
    },
    {
      title: 'nav.analysis',
      url: '/dashboard/analysis',
      icon: DASHBOARD_ROUTES.analysis.icon,
      isActive: isActive('analysis'),
    },
    {
      title: 'nav.realtime',
      url: '/dashboard/realtime',
      icon: DASHBOARD_ROUTES.realtime.icon,
      isActive: isActive('realtime'),
    },
    {
      title: 'nav.check',
      url: '/dashboard/check',
      icon: DASHBOARD_ROUTES.check.icon,
      isActive: isActive('check'),
    },
  ]

  const settingsItems: SidebarNavItem[] = [
    {
      title: 'nav.migrate',
      url: '/dashboard/migrate',
      icon: DASHBOARD_ROUTES.migrate.icon,
      isActive: isActive('migrate'),
    },
  ]

  return (
    <Sidebar side={direction === 'rtl' ? 'right' : 'left'} collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to="/" title={APP_CONFIG.title} />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-full">
                <img
                  src="/sink.png"
                  alt=""
                  width={32}
                  height={32}
                  className="size-8 rounded-full"
                />
              </div>
              <div className="grid flex-1 text-start text-sm/tight">
                <span className="truncate font-medium">{APP_CONFIG.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {t('sidebar.subtitle')}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain platformItems={platformItems} settingsItems={settingsItems} />
        <NavSecondary className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}
