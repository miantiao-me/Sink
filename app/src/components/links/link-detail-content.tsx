import { router } from 'expo-router'
import { Trash2 } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'

import { LinkInlineChart } from '@/components/links/link-inline-chart'
import { ActionRow, BklitCard, useToast } from '@/components/ui'
import type { SinkLink } from '@/lib/api/types'
import { copyAppText } from '@/lib/clipboard'
import { buildShortURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import {
  confirmDeleteLink,
  openExternalUrl,
  openLinkEditor,
  shareShortUrl,
} from '@/lib/links/actions'
import { useLinkCounter, useLinksStore } from '@/lib/links/provider'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { LinkDetailHero } from './link-detail-hero'
import { LinkMetadataCard, LinkOgPreviewCard, LinkRoutingCard } from './link-detail-sections'

interface LinkDetailContentProps {
  link: SinkLink
  refreshKey?: number
  /** Splits cards into two symmetric columns on regular width to keep the fold clear. */
  twoColumn?: boolean
  foldGap?: number
  /** Surfaces an inline Edit action when rendered inside a split detail pane. */
  showInlineEditAction?: boolean
  onDeleted?: () => void
}

export function LinkDetailContent({
  link,
  refreshKey = 0,
  twoColumn = false,
  foldGap = 20,
  showInlineEditAction = false,
  onDeleted,
}: LinkDetailContentProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const { serverURL, serverDisplay, instanceConfig } = useSession()
  const { deleteLink } = useLinksStore()
  const counter = useLinkCounter(link.id)
  const toast = useToast()

  const shortURL = buildShortURL(serverURL, link.slug, link.domain)

  const handleCopy = async () => {
    await copyAppText(shortURL)
    toast.show(t('links.copied'))
  }

  const handleShare = () => {
    void shareShortUrl(shortURL)
  }

  const handleOpen = () => {
    void openExternalUrl(link.url)
  }

  const handleEdit = () => {
    if (instanceConfig?.previewMode) {
      toast.show(t('links.preview_no_edit'), 'error')
      return
    }
    openLinkEditor({ id: link.id, slug: link.slug })
  }

  const handleDelete = () => {
    if (instanceConfig?.previewMode) {
      toast.show(t('links.preview_no_delete'), 'error')
      return
    }
    confirmDeleteLink({
      link,
      serverDisplay,
      deleteLink,
      onSuccess: () => {
        toast.show(t('links.deleted'))
        onDeleted?.()
      },
      onError: (message) => toast.show(message || t('links.delete_failed'), 'error'),
    })
  }

  const heroCard = (
    <LinkDetailHero
      link={link}
      onCopy={handleCopy}
      onEdit={handleEdit}
      onOpen={handleOpen}
      onOpenQr={() =>
        router.push({
          pathname: '/qr-code',
          params: { shortURL, slug: link.slug },
        })
      }
      onShare={handleShare}
      shortURL={shortURL}
      showInlineEditAction={showInlineEditAction}
    />
  )

  const chartCard = (
    <LinkInlineChart
      lifetimeVisits={counter?.visits}
      linkId={link.id}
      onOpenFullAnalytics={() =>
        router.navigate({
          pathname: '/(tabs)/analytics',
          params: { slug: link.slug },
        })
      }
      refreshKey={refreshKey}
      slug={link.slug}
    />
  )

  const ogCard = <LinkOgPreviewCard link={link} serverURL={serverURL} shortURL={shortURL} />
  const routingCard = <LinkRoutingCard link={link} />
  const detailsCard = <LinkMetadataCard link={link} onOpen={handleOpen} />

  const deleteCard = (
    <BklitCard>
      <ActionRow
        destructive
        icon={<Trash2 color={colors.negative} size={16} strokeWidth={2} />}
        onPress={handleDelete}
        title={t('links.action_delete')}
      />
    </BklitCard>
  )

  if (twoColumn) {
    return (
      <View style={[styles.twoColRow, { gap: foldGap }]}>
        <View style={styles.col}>
          {heroCard}
          {routingCard}
          {detailsCard}
          {deleteCard}
        </View>
        <View style={styles.col}>
          {chartCard}
          {ogCard}
        </View>
      </View>
    )
  }

  return (
    <View style={styles.singleCol}>
      {heroCard}
      {chartCard}
      {ogCard}
      {routingCard}
      {detailsCard}
      {deleteCard}
    </View>
  )
}

const styles = StyleSheet.create({
  singleCol: {
    gap: 16,
  },
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  col: {
    flex: 1,
    gap: 16,
  },
})
