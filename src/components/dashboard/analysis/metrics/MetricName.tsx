import { Link, useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { getLanguageName, getRegionName } from '@/lib/intl'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

import { MetricNameIcon } from './MetricNameIcon'

const ICON_METRIC_TYPES = new Set(['os', 'browser', 'browserType', 'device', 'deviceType'])

export function MetricName({ name, type }: { name: string; type: string }) {
  const { t, i18n } = useTranslation()
  const { searchStr } = useLocation()
  const updateFilter = useAnalysisStore((state) => state.updateFilter)

  if (type === 'utm_source' || type === 'utm_campaign') {
    const label = name || t('dashboard.none')
    return (
      <div className="w-full min-w-0 text-start">
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-start rounded-sm text-start leading-5 text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-label={`${t(`dashboard.metrics.${type}`)}: ${label}`}
          onClick={() => updateFilter(type, name)}
        >
          <span className="min-w-0 break-words">{label}</span>
        </button>
      </div>
    )
  }

  if (name && type === 'referer') {
    return (
      <div className="w-full min-w-0 text-start">
        <a
          href={`http://${name}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full min-w-0 items-start gap-1.5 hover:underline"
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
          <span dir="ltr" className="min-w-0 break-all rtl:text-right">
            {name}
          </span>
        </a>
      </div>
    )
  }

  if (name && type === 'slug') {
    return (
      <div className="w-full min-w-0 text-start">
        <Link
          to="/dashboard/link"
          search={getDashboardLinkDetailSearch(name, searchStr)}
          className="inline-flex w-full min-w-0 items-start justify-start hover:underline"
        >
          <span dir="ltr" className="w-full break-all rtl:text-right">
            {name}
          </span>
        </Link>
      </div>
    )
  }

  if (name && ICON_METRIC_TYPES.has(type)) {
    return (
      <div className="w-full min-w-0 text-start">
        <MetricNameIcon name={name} type={type} />
      </div>
    )
  }

  const formatted = !name
    ? t('dashboard.none')
    : type === 'country'
      ? `${getFlag(name)} ${getRegionName(name, i18n.language)}`
      : type === 'language'
        ? getLanguageName(name, i18n.language)
        : name

  return (
    <div className="w-full min-w-0 text-start">
      <div className="w-full break-words">{formatted}</div>
    </div>
  )
}
