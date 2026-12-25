import { router, Stack, useLocalSearchParams } from 'expo-router'
import { Link2, Pencil } from 'lucide-react-native'
import { useCallback, useMemo } from 'react'
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'

import { LinkDetailContent } from '@/components/links/link-detail-content'
import { EmptyState, IconButton, LinkDetailSkeleton, showToast } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'
import { openLinkEditor } from '@/lib/links/actions'
import { useHydratedLink } from '@/lib/links/use-hydrated-link'
import { useSession } from '@/lib/session/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

export default function LinkDetailScreen() {
  const { id, slug: slugParam } = useLocalSearchParams<{
    id?: string
    slug?: string
  }>()
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const layout = useAdaptiveLayout()
  const { instanceConfig } = useSession()

  const hydrated = useHydratedLink({ id, slug: slugParam })
  const link = hydrated.state.status === 'ready' ? hydrated.state.link : null

  const handleOpenEditor = useCallback(() => {
    if (!link) return
    if (instanceConfig?.previewMode) {
      showToast(t('links.preview_no_edit'), 'error')
      return
    }
    openLinkEditor({ id: link.id, slug: link.slug })
  }, [instanceConfig?.previewMode, link, t])

  const androidScreenOptions = useMemo(
    () => ({
      headerRight: () => (
        <IconButton accessibilityLabel={t('detail.edit_link')} onPress={handleOpenEditor}>
          <Pencil color={colors.fg} size={18} strokeWidth={2} />
        </IconButton>
      ),
    }),
    [colors.fg, handleOpenEditor, t],
  )

  const contentInsets = {
    paddingLeft: layout.paddingLeft,
    paddingRight: layout.paddingRight,
  }

  const titleSlug = link?.slug ?? slugParam
  if (hydrated.state.status === 'missing') {
    return (
      <>
        <Stack.Title>{t('detail.title_fallback')}</Stack.Title>
        <View style={[styles.missingWrap, contentInsets, { backgroundColor: colors.bg }]}>
          <EmptyState
            actionLabel={t('common.go_back')}
            description={t('detail.unavailable_desc')}
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            onAction={() => router.back()}
            title={t('detail.unavailable_title')}
          />
        </View>
      </>
    )
  }

  return (
    <>
      <Stack.Title>{titleSlug ? `/${titleSlug}` : t('detail.title_fallback')}</Stack.Title>

      {!link ? null : Platform.OS === 'ios' ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            accessibilityLabel={t('detail.edit_link')}
            icon="pencil"
            onPress={handleOpenEditor}
          >
            {t('common.edit')}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : (
        <Stack.Screen options={androidScreenOptions} />
      )}

      <ScrollView
        contentContainerStyle={[styles.content, contentInsets]}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            enabled={!!link}
            onRefresh={hydrated.refresh}
            refreshing={hydrated.refreshing}
            tintColor={colors.muted}
          />
        }
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        {link ? (
          <LinkDetailContent
            foldGap={layout.foldGap}
            link={link}
            onDeleted={() => router.back()}
            refreshKey={hydrated.refreshKey}
            twoColumn={layout.isRegularWidth}
          />
        ) : (
          <LinkDetailSkeleton twoColumn={layout.isRegularWidth} foldGap={layout.foldGap} />
        )}
      </ScrollView>
    </>
  )
}

const styles = StyleSheet.create({
  missingWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  content: {
    paddingTop: 8,
    paddingBottom: BKLIT_SPACING.screen,
  },
})
