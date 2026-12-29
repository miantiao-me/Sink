import { CheckCircle2, ExternalLink, Pencil, Plus, QrCode } from 'lucide-react'
import { useState } from 'react'

import type { Link } from '#shared/schemas/link'
import type { LinkSearchItem } from '#shared/types/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import type { Translator } from '~/lib/i18n'
import type { InstanceProfile } from '~/lib/storage'
import { buildDashboardLinkUrl, buildShortUrl } from '~/lib/url'

import { CopyButton } from './CopyButton'
import { EditLinkDialog } from './EditLinkDialog'
import { LinkStatsCard } from './LinkStatsCard'
import { QrCodePreview } from './QrCodePopover'

interface ShortLinkResultCardProps {
  mode: 'existing' | 'created'
  instance: InstanceProfile
  slug: string
  shortUrl: string
  targetUrl: string
  link?: Link
  comment?: string
  tags?: string[]
  copiedOnCreate?: boolean
  matches?: LinkSearchItem[]
  onSelectSlug?: (slug: string) => void
  onUpdated?: (updated: Link) => void
  onCreateAnother: () => void
  locale: string
  t: Translator
}

function getStatusBadgeLabel(
  mode: 'existing' | 'created',
  copiedOnCreate: boolean,
  t: Translator,
): string {
  if (mode === 'existing') return t('popup.existing.badge')
  return copiedOnCreate ? t('popup.created.badge') : t('popup.created.badge_plain')
}

export function ShortLinkResultCard({
  mode,
  instance,
  slug,
  shortUrl,
  targetUrl,
  link,
  comment,
  tags,
  copiedOnCreate = false,
  matches,
  onSelectSlug,
  onUpdated,
  onCreateAnother,
  locale,
  t,
}: ShortLinkResultCardProps) {
  const [editOpen, setEditOpen] = useState(false)
  const dashboardUrl = buildDashboardLinkUrl(instance.origin, slug)
  const displayTags = link?.tags?.length ? link.tags : (tags ?? [])
  const displayComment = link?.comment ?? comment

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant={mode === 'created' ? 'default' : 'secondary'} className="gap-1 font-normal">
          <CheckCircle2 className="size-3" aria-hidden="true" />
          {getStatusBadgeLabel(mode, copiedOnCreate, t)}
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={onCreateAnother}
        >
          <Plus className="size-3" aria-hidden="true" />
          {mode === 'created' ? t('popup.created.new') : t('popup.existing.create_another')}
        </Button>
      </div>

      <Collapsible key={shortUrl} className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <a
            href={shortUrl}
            target="_blank"
            rel="nofollow noopener noreferrer"
            dir="ltr"
            className="min-w-0 flex-1 truncate font-mono text-sm font-medium text-foreground hover:underline rtl:text-right"
            title={shortUrl}
          >
            {shortUrl.replace(/^https?:\/\//, '')}
          </a>
          <div className="flex shrink-0 items-center gap-1">
            <CopyButton
              text={shortUrl}
              variant="ghost"
              size="icon-sm"
              copiedLabel={t('common.copied')}
              failedLabel={t('common.copy_failed')}
              ariaLabel={t('sidepanel.copy_short', { url: shortUrl })}
            />
            <CollapsibleTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('popup.qr.show')}
                  title={t('popup.qr.show')}
                />
              }
            >
              <QrCode className="size-3.5" aria-hidden="true" />
            </CollapsibleTrigger>
          </div>
        </div>
        <CollapsibleContent>
          <QrCodePreview url={shortUrl} slug={slug} t={t} />
        </CollapsibleContent>
      </Collapsible>

      <p
        dir="ltr"
        className="truncate text-xs text-muted-foreground rtl:text-right"
        title={targetUrl}
      >
        {targetUrl}
      </p>

      {displayComment || displayTags.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {displayComment ? (
            <p className="line-clamp-2 text-xs wrap-anywhere text-foreground/80">
              {displayComment}
            </p>
          ) : null}
          {displayTags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {displayTags.map((tag) => (
                <Badge key={tag} variant="outline" className="max-w-full text-[11px] font-normal">
                  <span className="truncate" title={tag}>
                    #{tag}
                  </span>
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {matches && matches.length > 1 && onSelectSlug ? (
        <div className="flex flex-col gap-1.5 border-t border-border pt-2">
          <span className="text-[11px] text-muted-foreground">
            {t('popup.existing.matches', { count: matches.length })}
          </span>
          <div className="flex flex-wrap gap-1">
            {matches.map((item) => {
              const isActive = item.slug === slug
              return (
                <Button
                  key={item.slug}
                  type="button"
                  size="xs"
                  variant={isActive ? 'secondary' : 'outline'}
                  className={cn(
                    'max-w-full font-mono text-[11px]',
                    isActive && 'border-foreground/20',
                  )}
                  onClick={() => onSelectSlug(item.slug)}
                  title={buildShortUrl(instance.origin, item.slug, item.domain)}
                >
                  <span dir="ltr" className="truncate">
                    /{item.slug}
                  </span>
                </Button>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={() => setEditOpen(true)}
        >
          <Pencil className="size-3" aria-hidden="true" />
          <span>{t('popup.quick_edit')}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={() => {
            void browser.tabs.create({ url: dashboardUrl })
          }}
        >
          <span>{t('popup.open_in_dashboard')}</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </Button>
      </div>

      <EditLinkDialog
        open={editOpen}
        instance={instance}
        slug={slug}
        t={t}
        onOpenChange={setEditOpen}
        onSaved={(updated) => onUpdated?.(updated)}
      />

      {mode === 'existing' ? (
        <LinkStatsCard instance={instance} linkId={link?.id} slug={slug} locale={locale} t={t} />
      ) : null}
    </div>
  )
}
