import { Link, useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'

import type { SidebarNavItem } from './AppSidebar'

export function NavMain({
  platformItems,
  settingsItems,
}: {
  platformItems: SidebarNavItem[]
  settingsItems: SidebarNavItem[]
}) {
  const { t } = useTranslation()
  const { isMobile, setOpenMobile } = useSidebar()
  const { pathname } = useLocation()

  useEffect(() => {
    if (isMobile) setOpenMobile(false)
  }, [pathname, isMobile, setOpenMobile])

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>{t('sidebar.platform')}</SidebarGroupLabel>
        <SidebarMenu>
          {platformItems.map((item) => {
            const Icon = item.icon
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  tooltip={t(item.title)}
                  isActive={item.isActive}
                  render={<Link to={item.url} />}
                >
                  <Icon aria-hidden="true" />
                  <span>{t(item.title)}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroup>

      <SidebarGroup>
        <SidebarGroupLabel>{t('sidebar.settings')}</SidebarGroupLabel>
        <SidebarMenu>
          {settingsItems.map((item) => {
            const Icon = item.icon
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  tooltip={t(item.title)}
                  isActive={item.isActive}
                  render={<Link to={item.url} />}
                >
                  <Icon aria-hidden="true" />
                  <span>{t(item.title)}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroup>
    </>
  )
}
