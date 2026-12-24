import { Link2 } from 'lucide-react-native'
import { memo } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'

import { EmptyState, LinkDetailSkeleton } from '@/components/ui'
import type { SinkLink } from '@/lib/api/types'
import { useI18n } from '@/lib/i18n/provider'
import { useHydratedLink } from '@/lib/links/use-hydrated-link'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { LinkDetailContent } from './link-detail-content'

/**
 * Right-hand detail pane used on regular-width displays (iPhone Duo inner / iPad).
 * Hydrates synthetic search items via `queryLink` on demand and supports pull-to-refresh.
 */
export const SplitDetailPane = memo(function SplitDetailPane({
  link,
  paddingRight,
  onCleared,
}: {
  link: SinkLink | null
  paddingRight: number
  onCleared: () => void
}) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const hydrated = useHydratedLink({ id: link?.id, slug: link?.slug })

  const resolvedLink = hydrated.state.status === 'ready' ? hydrated.state.link : link
  const showSkeleton = Boolean(link && hydrated.state.status === 'loading')

  return (
    <ScrollView
      contentContainerStyle={[styles.detailPaneContent, { paddingRight }]}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        resolvedLink ? (
          <RefreshControl
            onRefresh={hydrated.refresh}
            refreshing={hydrated.refreshing}
            tintColor={colors.muted}
          />
        ) : undefined
      }
      showsVerticalScrollIndicator={false}
      style={[styles.detailPane, { backgroundColor: colors.bg }]}
    >
      {showSkeleton ? (
        <LinkDetailSkeleton />
      ) : resolvedLink ? (
        <LinkDetailContent
          key={resolvedLink.slug}
          link={resolvedLink}
          onDeleted={onCleared}
          refreshKey={hydrated.refreshKey}
          showInlineEditAction
        />
      ) : (
        <View style={styles.detailEmpty}>
          <EmptyState
            description={t('links.select_desc')}
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            title={t('links.select_title')}
          />
        </View>
      )}
    </ScrollView>
  )
})

const styles = StyleSheet.create({
  detailPane: {
    flex: 1,
  },
  detailPaneContent: {
    paddingTop: 8,
    paddingBottom: BKLIT_SPACING.screen,
    flexGrow: 1,
  },
  detailEmpty: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 80,
  },
})
