import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarPlus2,
  EyeOff,
  Flame,
  Hourglass,
  Lock,
  MousePointerClick,
  Server,
  ShieldAlert,
  Split,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { parseURL } from 'ufo'

import { SinkLogo } from '@/components/SinkLogo'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { useLinkCountersContext } from '@/hooks/use-link-counters'
import { getFaviconUrl } from '@/lib/geo-chart'
import { longDate, shortDate } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import type { DashboardLink } from '@/types/dashboard-links'

import { LinkActions } from './LinkActions'

export interface LinkCardProps {
  link: DashboardLink
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: (slug: string) => void
}

export function LinkCard({
  link,
  selectable = false,
  selected = false,
  onToggleSelect,
}: LinkCardProps) {
  const queryClient = useQueryClient()
  const { t, i18n } = useTranslation()
  const isAdmin = useAuthStore((state) => state.isAdmin)
  const accessEnabled = useAuthStore((state) => state.accessEnabled)
  const countersCtx = useLinkCountersContext()
  const [nowUnix] = useState(() => Math.floor(Date.now() / 1000))

  const showOwnerControls = isAdmin && accessEnabled
  const ownerLabel = showOwnerControls && link.ownerEmail ? link.ownerEmail : undefined

  const counters = countersCtx?.countersMap[link.id]
  const countersError = countersCtx?.counterErrorIds.has(link.id) ?? false
  const statItems = counters
    ? [
        {
          key: 'visits',
          icon: MousePointerClick,
          value: counters.visits,
          label: t('links.stats.visits', { count: counters.visits }),
          name: t('dashboard.visits'),
        },
        {
          key: 'visitors',
          icon: Users,
          value: counters.visitors,
          label: t('links.stats.visitors', { count: counters.visitors }),
          name: t('dashboard.visitors'),
        },
        {
          key: 'referers',
          icon: Flame,
          value: counters.referers,
          label: t('links.stats.referers', { count: counters.referers }),
          name: t('dashboard.referers'),
        },
      ]
    : []

  const host = typeof window !== 'undefined' ? window.location.host : ''
  const protocol = typeof window !== 'undefined' ? window.location.protocol : 'https:'
  const displayHost = link.domain || host
  const shortLink = `${protocol}//${displayHost}/${link.slug}`

  const targetHost = parseURL(link.url).host
  const linkIcon = link.favicon || getFaviconUrl(targetHost)
  const isExpired = Boolean(link.expiration && link.expiration <= nowUnix)
  const hasRouting = Boolean(
    (link.geo && Object.keys(link.geo).length > 0) || link.apple || link.google,
  )
  const featureBadges = [
    link.password ? { key: 'password', icon: Lock, label: t('links.form.password_label') } : null,
    hasRouting
      ? {
          key: 'routing',
          icon: Split,
          label:
            link.geo && Object.keys(link.geo).length > 0
              ? t('links.form.geo_routing')
              : t('links.form.device_redirect'),
        }
      : null,
    link.cloaking ? { key: 'cloaking', icon: EyeOff, label: t('links.form.cloaking_label') } : null,
    link.proxy ? { key: 'proxy', icon: Server, label: t('links.form.proxy_label') } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)
  const noteText = link.comment?.trim() ?? ''
  const noteTitle = noteText.split('\n')[0]?.trim() ?? ''
  const tags = link.tags ?? []
  const visibleTags = tags.slice(0, 2)
  const hiddenTagCount = Math.max(0, tags.length - visibleTags.length)
  const detailSearch = getDashboardLinkDetailSearch(link.slug)

  function showLinkSnapshot() {
    // Show the list snapshot immediately and revalidate it on the detail route.
    queryClient.setQueryData(['link-detail', link.slug], link, { updatedAt: 0 })
  }

  return (
    <Card
      size="sm"
      className={cn('relative isolate h-full min-w-0', selected && 'ring-2 ring-primary/60')}
    >
      <CardContent className="flex h-full min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-h-10 min-w-0 items-center gap-2">
          {selectable ? (
            <div className="relative z-20 flex">
              <Checkbox
                checked={selected}
                aria-label={t('links.batch.select_item', { slug: link.slug })}
                onCheckedChange={() => onToggleSelect?.(link.slug)}
              />
            </div>
          ) : null}
          <div className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3">
            <Avatar>
              <AvatarImage src={linkIcon} alt={link.slug} loading="lazy" />
              <AvatarFallback>
                <SinkLogo size={24} />
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex min-w-0 items-center">
                <Link
                  dir={noteText ? undefined : 'ltr'}
                  className="min-w-0 truncate rounded-md leading-5 font-bold outline-none group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:z-10 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                  to="/dashboard/link"
                  search={detailSearch}
                  onClick={showLinkSnapshot}
                >
                  {noteText ? (
                    <Tooltip>
                      <TooltipTrigger
                        render={<span className="relative z-20 block truncate">{noteTitle}</span>}
                      />
                      <TooltipContent className="max-w-[90svw]">
                        <p className="break-words whitespace-pre-line">{noteText}</p>
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <>
                      <span className="sm:hidden">
                        {link.domain ? `${link.domain}/${link.slug}` : link.slug}
                      </span>
                      <span className="hidden sm:inline">
                        {displayHost}/{link.slug}
                      </span>
                    </>
                  )}
                </Link>

                {link.unsafe ? (
                  <span
                    title={t('links.unsafe')}
                    className="ms-1 inline-flex shrink-0 text-destructive"
                  >
                    <ShieldAlert aria-hidden="true" className="size-4" />
                    <span className="sr-only">{t('links.unsafe')}</span>
                  </span>
                ) : null}
                {featureBadges.map((item) => {
                  const Icon = item.icon
                  return (
                    <Tooltip key={item.key}>
                      <TooltipTrigger
                        render={
                          <span
                            className="relative z-20 ms-1 inline-flex shrink-0 text-muted-foreground"
                            aria-label={item.label}
                          >
                            <Icon aria-hidden="true" className="size-3.5" />
                          </span>
                        }
                      />
                      <TooltipContent>{item.label}</TooltipContent>
                    </Tooltip>
                  )
                })}
                {isExpired ? (
                  <Badge variant="destructive" className="ms-1 shrink-0">
                    {t('links.expired')}
                  </Badge>
                ) : null}
                {ownerLabel ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Badge
                          variant="outline"
                          className="relative z-20 ms-1 max-w-[min(60%,12rem)] min-w-0 shrink"
                          render={
                            <Link
                              to="/dashboard/link"
                              search={detailSearch}
                              onClick={showLinkSnapshot}
                            />
                          }
                        >
                          <span className="min-w-0 truncate">{ownerLabel}</span>
                        </Badge>
                      }
                    />
                    <TooltipContent>
                      <span className="min-w-0 wrap-anywhere">{ownerLabel}</span>
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </div>

              {noteTitle ? (
                <p dir="ltr" className="truncate text-sm text-muted-foreground rtl:text-right">
                  <span className="sm:hidden">
                    {link.domain ? `${link.domain}/${link.slug}` : link.slug}
                  </span>
                  <span className="hidden sm:inline">
                    {displayHost}/{link.slug}
                  </span>
                </p>
              ) : null}
            </div>
          </div>

          <LinkActions
            link={link}
            shortLink={shortLink}
            icon={linkIcon}
            showOwnerControls={showOwnerControls}
          />
        </div>

        <p
          dir="ltr"
          className="truncate text-sm text-muted-foreground rtl:text-right"
          title={link.url}
        >
          {link.url}
        </p>

        <div className="mt-auto flex flex-col gap-3">
          {tags.length > 0 ? (
            <div className="flex h-5 w-full min-w-0 items-center gap-1">
              {visibleTags.map((tag) => (
                <Badge key={tag} variant="outline" className="max-w-24 min-w-0 shrink truncate">
                  {tag}
                </Badge>
              ))}
              {hiddenTagCount > 0 ? (
                <Badge
                  variant="outline"
                  dir="ltr"
                  className="shrink-0 text-muted-foreground tabular-nums"
                >
                  +{hiddenTagCount}
                </Badge>
              ) : null}
            </div>
          ) : null}

          <div className="flex h-5 w-full min-w-0 items-center gap-2 text-sm">
            {countersCtx ? (
              <div className="flex shrink-0 items-center gap-1 tabular-nums">
                {countersError ? (
                  <Button
                    type="button"
                    variant="link"
                    className="relative z-20 h-5 px-0 text-xs text-destructive"
                    aria-label={t('links.stats.retry', { slug: link.slug })}
                    onClick={() => countersCtx.retryCounter(link.id)}
                  >
                    {t('common.try_again')}
                  </Button>
                ) : counters ? (
                  statItems.map((item) => {
                    const Icon = item.icon
                    return (
                      <Tooltip key={item.key}>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              className="relative z-20 inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                              aria-label={item.label}
                            >
                              <Badge variant="secondary" className="shrink-0">
                                <Icon aria-hidden="true" className="size-3.5" />
                                {item.value}
                              </Badge>
                            </button>
                          }
                        />
                        <TooltipContent>{item.name}</TooltipContent>
                      </Tooltip>
                    )
                  })
                ) : (
                  <Skeleton className="h-5 w-28 rounded-full bg-secondary" />
                )}
              </div>
            ) : null}

            <div className="ms-auto flex shrink-0 items-center space-x-2 text-xs text-muted-foreground">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      className="relative z-20 inline-flex items-center rounded-sm leading-5 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      aria-label={t('links.created_at')}
                    >
                      <CalendarPlus2 aria-hidden="true" className="me-1 size-3.5" />
                      <span className="tabular-nums">
                        {shortDate(link.createdAt, i18n.language)}
                      </span>
                    </button>
                  }
                />
                <TooltipContent>
                  <div className="flex flex-col">
                    <p>
                      {t('links.created_at')}: {longDate(link.createdAt, i18n.language)}
                    </p>
                    <p>
                      {t('links.updated_at')}: {longDate(link.updatedAt, i18n.language)}
                    </p>
                  </div>
                </TooltipContent>
              </Tooltip>

              {link.expiration ? (
                <>
                  <Separator orientation="vertical" className="h-3.5" />
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="relative z-20 inline-flex items-center rounded-sm leading-5 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          aria-label={t('links.expires_at')}
                        >
                          <Hourglass aria-hidden="true" className="me-1 size-3.5" />
                          <span className="tabular-nums">
                            {shortDate(link.expiration, i18n.language)}
                          </span>
                        </button>
                      }
                    />
                    <TooltipContent>
                      {t('links.expires_at')}: {longDate(link.expiration, i18n.language)}
                    </TooltipContent>
                  </Tooltip>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
