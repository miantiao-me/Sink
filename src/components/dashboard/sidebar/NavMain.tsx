import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { DASHBOARD_ROUTES, useDashboardRoute } from '@/hooks/use-dashboard-route'

const groups = [
  { label: 'sidebar.management', pages: ['links'] },
  { label: 'sidebar.analytics', pages: ['analysis', 'realtime'] },
  { label: 'sidebar.maintenance', pages: ['check', 'migrate'] },
] as const

export function NavMain() {
  const { isActive } = useDashboardRoute()
  const { t } = useTranslation()
  return groups.map(({ label, pages }) => (
    <SidebarGroup key={label}>
      <SidebarGroupLabel>{t(label)}</SidebarGroupLabel>
      <SidebarMenu>
        {pages.map((page) => {
          const { icon: Icon, titleKey, paths } = DASHBOARD_ROUTES[page]
          const title = t(titleKey)
          return (
            <SidebarMenuItem key={page}>
              <SidebarMenuButton
                tooltip={title}
                isActive={isActive(page)}
                render={<Link to={paths[0]} />}
              >
                <Icon aria-hidden="true" />
                <span>{title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  ))
}
