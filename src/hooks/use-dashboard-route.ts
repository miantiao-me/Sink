import { useLocation } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { Activity, ChartArea, FolderSync, Link2, ScanSearch } from 'lucide-react'

export interface DashboardRouteConfig {
  readonly paths: readonly string[]
  readonly titleKey: string
  readonly icon: LucideIcon
}

export const DASHBOARD_ROUTES = {
  links: {
    paths: ['/dashboard/links'],
    titleKey: 'nav.links',
    icon: Link2,
  },
  link: {
    paths: ['/dashboard/link'],
    titleKey: 'nav.links',
    icon: Link2,
  },
  analysis: {
    paths: ['/dashboard/analysis'],
    titleKey: 'nav.analysis',
    icon: ChartArea,
  },
  realtime: {
    paths: ['/dashboard/realtime'],
    titleKey: 'nav.realtime',
    icon: Activity,
  },
  check: {
    paths: ['/dashboard/check'],
    titleKey: 'nav.check',
    icon: ScanSearch,
  },
  migrate: {
    paths: ['/dashboard/migrate'],
    titleKey: 'nav.migrate',
    icon: FolderSync,
  },
} as const satisfies Record<string, DashboardRouteConfig>

export type DashboardRouteName = keyof typeof DASHBOARD_ROUTES

export function useDashboardRoute() {
  const { pathname } = useLocation()

  let currentPage: DashboardRouteName | '' = ''
  for (const [page, config] of Object.entries(DASHBOARD_ROUTES)) {
    if ((config.paths as readonly string[]).includes(pathname)) {
      currentPage = page as DashboardRouteName
      break
    }
  }

  const pageTitle = currentPage ? DASHBOARD_ROUTES[currentPage].titleKey : 'dashboard.title'
  const isActive = (page: DashboardRouteName) =>
    currentPage === page || (currentPage === 'link' && page === 'links')

  return { currentPage, pageTitle, isActive }
}
