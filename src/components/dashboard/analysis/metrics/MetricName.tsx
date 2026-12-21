import { Link, useLocation } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { getLanguageName, getRegionName } from '@/lib/intl'
import {
  ANALYSIS_DIMENSION_FILTER_KEYS,
  type AnalysisDimensionFilterKey,
  useAnalysisStore,
} from '@/stores/useAnalysisStore'

import { MetricNameIcon } from './MetricNameIcon'

const ICON_METRIC_TYPES = new Set(['os', 'browser', 'browserType', 'device', 'deviceType'])
const FILTERABLE_DIMENSIONS = new Set<string>(ANALYSIS_DIMENSION_FILTER_KEYS)

function isFilterableDimension(type: string): type is AnalysisDimensionFilterKey {
  return FILTERABLE_DIMENSIONS.has(type)
}

export function MetricName({ name, type }: { name: string; type: string }) {
  const { t, i18n } = useTranslation()
  const { searchStr } = useLocation()
  const updateFilter = useAnalysisStore((state) => state.updateFilter)

  if (name && type === 'slug') {
    return (
      <div className="w-full min-w-0 text-left">
        <Link
          to="/dashboard/link"
          search={getDashboardLinkDetailSearch(name, searchStr)}
          className="inline-flex w-full min-w-0 items-start justify-start hover:underline"
        >
          <span className="w-full break-all">{name}</span>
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
          <span className="min-w-0 break-all">{name}</span>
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
          onClick={() => updateFilter('referer', name)}
        >
          <Avatar className="size-5 shrink-0 p-0.5">
            <AvatarImage
              src={`https://favicon.domain.pizza/${name}?large=true`}
              alt={name}
              loading="lazy"
              width={20}
              height={20}
            />
            <AvatarFallback>
              <img src="/icon.png" alt={name} loading="lazy" width={20} height={20} />
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 break-all">{name}</span>
        </button>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={name}
          className="shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
    )
  }

  const label = !name
    ? t('dashboard.none')
    : type === 'country'
      ? `${getFlag(name)} ${getRegionName(name, i18n.language)}`
      : type === 'language'
        ? getLanguageName(name, i18n.language)
        : name

  const content =
    name && ICON_METRIC_TYPES.has(type) ? (
      <MetricNameIcon name={name} type={type} />
    ) : (
      <span className="min-w-0 break-words">{label}</span>
    )

  if (isFilterableDimension(type) && (name || type === 'utm_source' || type === 'utm_campaign')) {
    return (
      <div className="w-full min-w-0 text-left">
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-start rounded-sm text-left leading-5 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t(`dashboard.metrics.${type}`)}: ${label}`}
          onClick={() => updateFilter(type, name)}
        >
          {content}
        </button>
      </div>
    )
  }

  return (
    <div className="w-full min-w-0 text-left">
      <div className="w-full break-words">{content}</div>
    </div>
  )
}
