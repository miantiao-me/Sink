import { Link, useLocation } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SinkLogo } from '@/components/SinkLogo'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { isAnalysisDimensionKey, isUtmDimension } from '@/lib/dashboard-query'
import { formatMetricLabel, getFaviconUrl } from '@/lib/geo-chart'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

import { MetricNameIcon } from './MetricNameIcon'

const ICON_METRIC_TYPES = new Set(['os', 'browser', 'browserType', 'device', 'deviceType'])

export function MetricName({
  name,
  type,
  compact = false,
}: {
  name: string
  type: string
  compact?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { searchStr } = useLocation()
  const updateFilter = useAnalysisStore((state) => state.updateFilter)

  if (name && type === 'slug') {
    return (
      <div className="w-full min-w-0 text-start">
        <Link
          to="/dashboard/link"
          search={getDashboardLinkDetailSearch(name, searchStr)}
          className="inline-flex w-full min-w-0 items-start justify-start hover:underline"
        >
          <span
            dir="ltr"
            className={cn(compact ? 'truncate' : 'w-full break-all', 'rtl:text-right')}
            title={name}
          >
            {name}
          </span>
        </Link>
      </div>
    )
  }

  if (name && type === 'domain') {
    return (
      <div className="w-full min-w-0 text-start">
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-start rounded-sm text-start leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t('dashboard.metrics.domain')}: ${name}`}
          onClick={() => updateFilter('domain', name)}
        >
          <span
            dir="ltr"
            className={cn(compact ? 'truncate' : 'min-w-0 break-all', 'rtl:text-right')}
            title={name}
          >
            {name}
          </span>
        </button>
      </div>
    )
  }

  if (name && type === 'referer') {
    const href = /^https?:\/\//i.test(name) ? name : `https://${name}`
    return (
      <div className="flex w-full min-w-0 items-center gap-1.5 text-start">
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 rounded-sm text-start underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t('dashboard.metrics.referer')}: ${name}`}
          onClick={() => updateFilter('referer', name)}
        >
          <Avatar className="size-5 shrink-0 p-0.5">
            <AvatarImage
              src={getFaviconUrl(name)}
              alt={name}
              loading="lazy"
              width={20}
              height={20}
            />
            <AvatarFallback>
              <SinkLogo size={16} />
            </AvatarFallback>
          </Avatar>
          <span
            dir="ltr"
            className={cn(compact ? 'truncate' : 'min-w-0 break-all', 'rtl:text-right')}
            title={name}
          >
            {name}
          </span>
        </button>
        <a
          href={href}
          target="_blank"
          rel="nofollow noopener noreferrer"
          aria-label={name}
          className="shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
    )
  }

  const label = formatMetricLabel(name, type, i18n.language, t('dashboard.none'))

  const content =
    name && ICON_METRIC_TYPES.has(type) ? (
      <MetricNameIcon name={name} type={type} compact={compact} />
    ) : (
      <span className={compact ? 'truncate' : 'min-w-0 break-words'} title={label}>
        {label}
      </span>
    )

  if (isAnalysisDimensionKey(type) && (name || isUtmDimension(type))) {
    return (
      <div className="w-full min-w-0 text-start">
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-start rounded-sm text-start leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t(`dashboard.metrics.${type}`)}: ${label}`}
          onClick={() => updateFilter(type, name)}
        >
          {content}
        </button>
      </div>
    )
  }

  return (
    <div className="w-full min-w-0 text-start">
      <div className={compact ? 'truncate' : 'w-full break-words'}>{content}</div>
    </div>
  )
}
