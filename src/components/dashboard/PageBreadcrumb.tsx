import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

export interface PageBreadcrumbProps {
  title: string
  parent?: {
    label: string
    to: '/dashboard/links'
  }
}

export function PageBreadcrumb({ title, parent }: PageBreadcrumbProps) {
  const { t } = useTranslation()

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="min-w-0 flex-nowrap">
        <BreadcrumbItem className="shrink-0 whitespace-nowrap">
          <span className="text-muted-foreground">{t('dashboard.title')}</span>
        </BreadcrumbItem>
        {parent ? (
          <>
            <BreadcrumbSeparator className="shrink-0 rtl:rotate-180" />
            <BreadcrumbItem className="shrink-0 whitespace-nowrap">
              <BreadcrumbLink render={<Link to={parent.to} />}>{parent.label}</BreadcrumbLink>
            </BreadcrumbItem>
          </>
        ) : null}
        <BreadcrumbSeparator className="shrink-0 rtl:rotate-180" />
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage dir="auto" className="block truncate whitespace-nowrap">
            {title}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
