import { Link, useLocation } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { exclusionKeys } from '#shared/schemas/analytics'
import { SinkLogo } from '@/components/SinkLogo'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { isAnalysisDimensionKey, isUtmDimension } from '@/lib/dashboard-query'
import { formatMetricLabel, getFaviconUrl } from '@/lib/geo-chart'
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

  const excluded = Object.hasOwn(exclusionKeys, type)
    ? exclusionKeys[type as keyof typeof exclusionKeys]
    : undefined
  function apply(exclude: boolean) {
    if (!excluded || !isAnalysisDimensionKey(type)) return
    useAnalysisStore.setState(({ filters }) => {
      const next = { ...filters }
      delete next[type]
      delete next[excluded]
      next[exclude ? excluded : type] = name
      return { filters: next }
    })
  }
  const actions = excluded ? (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t('dashboard.filters') + ' ' + (name || t('dashboard.none'))}
          >
            <Ellipsis />
          </Button>
        }
      />
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => apply(false)}>{t('dashboard.only')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => apply(true)}>{t('dashboard.exclude')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null
  if (name && type === 'slug') {
    return (
      <div className="w-full min-w-0 text-left">
        <Link
          to="/dashboard/link"
          search={getDashboardLinkDetailSearch(name, searchStr)}
          className="inline-flex w-full min-w-0 items-start justify-start hover:underline"
        >
          <span className={compact ? 'truncate' : 'w-full break-all'} title={name}>
            {name}
          </span>
        </Link>
      </div>
    )
  }

  if (name && type === 'domain') {
    return (
      <div className="w-full min-w-0 text-left">
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-start rounded-sm text-left leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t('dashboard.metrics.domain')}: ${name}`}
          onClick={() => updateFilter('domain', name)}
        >
          <span className={compact ? 'truncate' : 'min-w-0 break-all'} title={name}>
            {name}
          </span>
        </button>
      </div>
    )
  }

  if (name && type === 'referer') {
    const href = /^https?:\/\//i.test(name) ? name : `https://${name}`
    return (
      <div className="flex w-full min-w-0 items-center gap-1.5 text-left">
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t('dashboard.metrics.referer')}: ${name}`}
          onClick={() => apply(false)}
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
          <span className={compact ? 'truncate' : 'min-w-0 break-all'} title={name}>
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
        {actions}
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
      <div className="flex w-full min-w-0 items-center gap-1 text-left">
        <button
          type="button"
          className="inline-flex max-w-full min-w-0 cursor-pointer items-start rounded-sm text-left leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t(`dashboard.metrics.${type}`)}: ${label}`}
          onClick={() => (excluded ? apply(false) : updateFilter(type, name))}
        >
          {content}
        </button>
        {actions}
      </div>
    )
  }

  return (
    <div className="w-full min-w-0 text-left">
      <div className={compact ? 'truncate' : 'w-full break-words'}>{content}</div>
    </div>
  )
}
