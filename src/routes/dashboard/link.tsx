import { Avatar } from '@base-ui/react/avatar'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useLocation, useNavigate } from '@tanstack/react-router'
import { AlertCircle, Inbox } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { parseURL } from 'ufo'

import { AnalysisPanel } from '@/components/dashboard/analysis/AnalysisPanel'
import { AnalysisSkeleton } from '@/components/dashboard/analysis/AnalysisSkeleton'
import { DashboardHeaderActions } from '@/components/dashboard/DashboardHeaderActions'
import { DatePicker } from '@/components/dashboard/DatePicker'
import { LinkCard } from '@/components/dashboard/links/LinkCard'
import { LinkSkeleton } from '@/components/dashboard/links/LinkSkeleton'
import { SinkLogo } from '@/components/SinkLogo'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  getDashboardLinkDetailSearch,
  parseSearchStringToQuery,
  useDashboardAnalysisRouteState,
} from '@/hooks/use-dashboard-route-state'
import { LinkCountersContext, useLinkCounters } from '@/hooks/use-link-counters'
import { apiFetch } from '@/lib/api'
import { parseDashboardSlug } from '@/lib/dashboard-query'
import { useAuthStore } from '@/stores/useAuthStore'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink } from '@/types/dashboard-links'

export const Route = createFileRoute('/dashboard/link')({
  ssr: false,
  beforeLoad: ({ location }) => {
    const slug = parseDashboardSlug(parseSearchStringToQuery(location.searchStr).slug)
    if (!slug) throw redirect({ to: '/dashboard/links', replace: true })
    return { slug }
  },
  component: LinkDetailPage,
})

function LinkDetailPage() {
  const { t } = useTranslation()
  const { slug } = Route.useRouteContext()
  const { searchStr } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const subscribeLinkUpdate = useLinksStore((state) => state.subscribeLinkUpdate)

  useDashboardAnalysisRouteState({ detail: true })

  const { countersMap, counterErrorIds, fetchCounters, resetCounters, retryCounter } =
    useLinkCounters()
  const countersContextValue = useMemo(
    () => ({ countersMap, counterErrorIds, retryCounter }),
    [countersMap, counterErrorIds, retryCounter],
  )

  const linkQuery = useQuery({
    queryKey: ['link-detail', slug],
    queryFn: ({ signal }) =>
      apiFetch<DashboardLink>('/api/link/query', {
        signal,
        query: { slug },
      }),
  })

  const link = linkQuery.isError ? null : linkQuery.data

  useEffect(() => {
    resetCounters()
    if (link?.id) void fetchCounters([link.id])
  }, [link?.id, fetchCounters, resetCounters])

  useEffect(() => {
    return subscribeLinkUpdate(({ link: updatedLink, type }) => {
      if (updatedLink.id !== link?.id) return

      if (type === 'delete') {
        void navigate({ to: '/dashboard/links', replace: true })
        return
      }

      if (type === 'edit') {
        const merged =
          updatedLink.ownerEmail === undefined && link.ownerEmail !== undefined
            ? { ...updatedLink, ownerEmail: link.ownerEmail }
            : updatedLink
        queryClient.setQueryData(['link-detail', updatedLink.slug], merged)
        if (updatedLink.slug !== slug) {
          void navigate({
            to: '/dashboard/link',
            search: getDashboardLinkDetailSearch(updatedLink.slug, searchStr),
            replace: true,
          })
        }
      }
    })
  }, [link, slug, searchStr, navigate, queryClient, subscribeLinkUpdate])

  return (
    <LinkCountersContext.Provider value={countersContextValue}>
      <div className="space-y-6">
        <h1 className="sr-only">
          {link?.slug ? `${t('links.group_title')}: ${link.slug}` : t('links.group_title')}
        </h1>
        <DashboardHeaderActions>
          <DatePicker />
        </DashboardHeaderActions>

        {link?.id ? (
          <>
            <LinkOverview link={link} />
            <AnalysisPanel link={link} />
          </>
        ) : linkQuery.isPending ? (
          <output aria-live="polite" className="block space-y-6">
            <LinkSkeleton />
            <AnalysisSkeleton />
            <span className="sr-only">{t('dashboard.loading')}</span>
          </output>
        ) : linkQuery.isError ? (
          <Alert variant="destructive" className="mx-auto max-w-xl">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>{t('links.load_failed')}</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  void linkQuery.refetch()
                }}
              >
                {t('common.try_again')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Card>
            <CardContent className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <Inbox className="size-8" aria-hidden="true" />
              <p className="text-sm">{t('links.no_results')}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </LinkCountersContext.Provider>
  )
}

function LinkOverview({ link }: { link: DashboardLink }) {
  const { t } = useTranslation()
  const disableOg = useAuthStore((state) => state.disableOg)
  if ((link.disableOg ?? disableOg) || !(link.title || link.description || link.image))
    return <LinkCard link={link} />

  const host = parseURL(link.url).host
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
        <LinkCard link={link} />
      </div>
      <Card size="sm" aria-label={t('links.form.og_settings')}>
        <CardContent className="min-w-0 flex-1 flex-row items-center gap-4">
          <Avatar.Root className="grid aspect-40/21 w-2/5 max-w-45 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
            <Avatar.Image
              src={link.image || link.favicon}
              alt={t('links.form.image_preview')}
              referrerPolicy="no-referrer"
              className={link.image ? 'size-full min-h-0 object-cover' : 'size-10 object-contain'}
            />
            <Avatar.Fallback>
              <SinkLogo size={40} />
            </Avatar.Fallback>
          </Avatar.Root>
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-semibold">{link.title || host}</p>
            {link.description ? (
              <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
                {link.description}
              </p>
            ) : null}
            <p dir="ltr" className="truncate pt-1 text-xs text-muted-foreground rtl:text-right">
              {link.domain || window.location.host}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
