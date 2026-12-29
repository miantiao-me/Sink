import { Link, useLocation } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
import { SinkLogo } from '@/components/SinkLogo'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { formatMetricLabel, getFaviconUrl } from '@/lib/geo-chart'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

import { MetricFilterActions } from './MetricFilterActions'
import { MetricNameIcon } from './MetricNameIcon'

const LTR_METRIC_TYPES = new Set(['slug', 'domain', 'referer'])
const ICON_METRIC_TYPES = new Set(['os', 'browser', 'browserType', 'device', 'deviceType'])

export function MetricName({
  name,
  type,
  compact = false,
  onFilter,
}: {
  name: string
  type: MetricField
  compact?: boolean
  onFilter?: () => void
}) {
  const { t, i18n } = useTranslation()
  const { searchStr } = useLocation()
  const selectMetric = useAnalysisStore((state) => state.selectMetric)
  const applyFilter = (exclude: boolean) => {
    selectMetric(type, name, exclude)
    onFilter?.()
  }
  const label = formatMetricLabel(name, type, i18n.language, t('dashboard.none'))
  const referer = type === 'referer' && name
  const text = (
    <span
      dir={name && LTR_METRIC_TYPES.has(type) ? 'ltr' : undefined}
      className={cn(
        compact ? 'truncate' : 'min-w-0 wrap-anywhere',
        LTR_METRIC_TYPES.has(type) && 'rtl:text-right',
      )}
      title={label}
    >
      {label}
    </span>
  )
  if (!name && (type === 'slug' || type === 'domain')) return text
  return (
    <div className="flex min-w-0 items-center gap-1 text-start">
      {type === 'slug' ? (
        <Link
          to="/dashboard/link"
          search={getDashboardLinkDetailSearch(name, searchStr)}
          className="inline-flex min-w-0 hover:underline"
        >
          {text}
        </Link>
      ) : (
        <button
          type="button"
          className="inline-flex min-w-0 cursor-pointer items-start gap-1.5 rounded-sm text-start leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={t('dashboard.metrics.' + type) + ': ' + label}
          onClick={() => applyFilter(false)}
        >
          {referer ? (
            <Avatar className="size-5 shrink-0 p-0.5">
              <AvatarImage src={getFaviconUrl(name)} alt="" loading="lazy" width={20} height={20} />
              <AvatarFallback>
                <SinkLogo size={16} />
              </AvatarFallback>
            </Avatar>
          ) : null}
          {name && ICON_METRIC_TYPES.has(type) ? (
            <MetricNameIcon name={name} type={type} compact={compact} />
          ) : (
            text
          )}
        </button>
      )}
      {referer ? (
        <a
          href={/^https?:\/\//i.test(name) ? name : 'https://' + name}
          target="_blank"
          rel="nofollow noopener noreferrer"
          aria-label={name}
          className="shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      ) : null}
      <MetricFilterActions label={label} onSelect={applyFilter} />
    </div>
  )
}
