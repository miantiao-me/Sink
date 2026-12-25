import { useDirection } from '@base-ui/react/direction-provider'
import { Link, useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { SinkLogo } from '@/components/SinkLogo'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'

import { NavMain } from './NavMain'
import { NavSecondary } from './NavSecondary'
import { NavUser } from './NavUser'

export function AppSidebar() {
  const { t } = useTranslation()
  const { setOpenMobile, isMobile } = useSidebar()
  const direction = useDirection()
  const { pathname } = useLocation()

  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, isMobile, setOpenMobile])

  return (
    <Sidebar side={direction === 'rtl' ? 'right' : 'left'} collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to="/" title={APP_CONFIG.title} />}>
              <SinkLogo size={32} className="size-8!" />
              <div className="grid flex-1 text-start text-base/tight">
                <span className="truncate font-bold text-foreground">{APP_CONFIG.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {t('sidebar.subtitle')}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain />
        <NavSecondary className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}
