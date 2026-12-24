import {
  BarChart3,
  ExternalLink,
  Lock,
  MoreHorizontal,
  MousePointerClick,
  Pencil,
  Trash2,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { Translator } from '~/lib/i18n'
import { formatNumberCount, formatShortDate } from '~/lib/stats'
import type { InstanceProfile } from '~/lib/storage'
import { buildDashboardLinkUrl, buildShortUrl } from '~/lib/url'

import { CopyButton } from './CopyButton'
import { LinkStatsCard } from './LinkStatsCard'
import { QrCodePopover } from './QrCodePopover'

export interface SidePanelLinkRecord {
  id?: string
  slug: string
  url: string
  domain?: string
  comment?: string
  tags?: string[]
  createdAt?: number
  expiration?: number
  password?: string
}

interface SidePanelLinkItemProps {
  instance: InstanceProfile
  item: SidePanelLinkRecord
  visits?: number
  nowMs: number
  expanded: boolean
  onToggleExpand: () => void
  onRequestEdit: (slug: string) => void
  onRequestDelete: (slug: string) => void
  locale: string
  t: Translator
}

export function SidePanelLinkItem({
  instance,
  item,
  visits,
  nowMs,
  expanded,
  onToggleExpand,
  onRequestEdit,
  onRequestDelete,
  locale,
  t,
}: SidePanelLinkItemProps) {
  const shortUrl = buildShortUrl(instance.origin, item.slug, item.domain)
  const dashboardUrl = buildDashboardLinkUrl(instance.origin, item.slug)
  const isExpired = Boolean(item.expiration && item.expiration * 1000 <= nowMs)

  return (
    <Card size="sm" className="min-w-0">
      <CardContent className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex min-h-5 flex-wrap items-center gap-1">
              <a
                href={shortUrl}
                target="_blank"
                rel="noreferrer"
                className="truncate font-mono text-sm font-medium text-foreground hover:underline"
                title={shortUrl}
              >
                /{item.slug}
              </a>
              {item.password ? (
                <span
                  title={t('sidepanel.password_protected')}
                  aria-label={t('sidepanel.password_protected')}
                  className="inline-flex shrink-0 text-muted-foreground"
                >
                  <Lock className="size-3" aria-hidden="true" />
                </span>
              ) : null}
              {item.domain ? (
                <Badge variant="outline" className="max-w-full font-mono text-[10px]">
                  <span className="truncate" title={item.domain}>
                    {item.domain}
                  </span>
                </Badge>
              ) : null}
              {isExpired ? (
                <Badge variant="destructive" className="text-[10px]">
                  {t('common.expired')}
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-xs text-muted-foreground" title={item.url}>
              {item.url}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <CopyButton
              text={shortUrl}
              variant="ghost"
              size="icon-xs"
              copiedLabel={t('common.copied')}
              failedLabel={t('common.copy_failed')}
              ariaLabel={t('sidepanel.copy_short', { url: shortUrl })}
            />
            <QrCodePopover url={shortUrl} slug={item.slug} t={t} size="icon-xs" />
            <Button
              type="button"
              variant={expanded ? 'secondary' : 'ghost'}
              size="icon-xs"
              aria-expanded={expanded}
              aria-label={t('sidepanel.stats.toggle')}
              title={t('sidepanel.stats.toggle')}
              onClick={onToggleExpand}
            >
              <BarChart3 className="size-3.5" aria-hidden="true" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('sidepanel.more_actions')}
                  />
                }
              >
                <MoreHorizontal className="size-3.5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => onRequestEdit(item.slug)}>
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>{t('popup.quick_edit')}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    void browser.tabs.create({ url: dashboardUrl })
                  }}
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span>{t('popup.open_in_dashboard')}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    void browser.tabs.create({ url: item.url })
                  }}
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span>{t('sidepanel.open_target')}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onRequestDelete(item.slug)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>{t('common.delete')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {item.comment ? (
          <p className="line-clamp-2 text-xs wrap-anywhere text-foreground/80">{item.comment}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            {item.tags?.map((tag) => (
              <Badge key={tag} variant="secondary" className="max-w-full text-[10px] font-normal">
                <span className="truncate" title={tag}>
                  #{tag}
                </span>
              </Badge>
            ))}
          </div>
          <div className="ml-auto flex h-5 min-w-24 items-center justify-end gap-2 text-[11px] text-muted-foreground">
            {visits !== undefined ? (
              <button
                type="button"
                className={cn(
                  'inline-flex h-5 items-center gap-1 rounded px-1 font-mono tabular-nums transition-colors hover:bg-muted hover:text-foreground',
                  expanded && 'bg-muted text-foreground',
                )}
                aria-expanded={expanded}
                aria-label={t('sidepanel.stats.toggle') + ' · ' + formatNumberCount(visits, locale)}
                onClick={onToggleExpand}
              >
                <MousePointerClick className="size-3" aria-hidden="true" />
                <span>{formatNumberCount(visits, locale)}</span>
              </button>
            ) : null}
            {item.createdAt ? (
              <span className="tabular-nums">{formatShortDate(item.createdAt, locale)}</span>
            ) : null}
          </div>
        </div>

        {expanded ? (
          <LinkStatsCard
            instance={instance}
            linkId={item.id}
            slug={item.slug}
            locale={locale}
            t={t}
            compact
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
