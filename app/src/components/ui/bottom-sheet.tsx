import Sheet, {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetScrollView,
  useBottomSheetTimingConfigs,
} from '@gorhom/bottom-sheet'
import type { ReactNode } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { useI18n } from '@/lib/i18n/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { Hairline } from './bklit-card'

interface BottomSheetProps {
  visible: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  children: ReactNode
}

function Backdrop(props: BottomSheetBackdropProps) {
  const { t } = useI18n()
  return (
    <BottomSheetBackdrop
      {...props}
      accessibilityLabel={t('common.dismiss_sheet')}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={0.32}
    />
  )
}

export function BottomSheet({ visible, onClose, title, subtitle, children }: BottomSheetProps) {
  const { colors } = useAppTheme()
  const layout = useAdaptiveLayout()
  const animationConfigs = useBottomSheetTimingConfigs({ duration: 160 })
  if (!visible) return null

  const horizontalInset = layout.isRegularWidth ? Math.max(0, (layout.width - 520) / 2) : 0
  const hasHeader = Boolean(title || subtitle)

  return (
    <Modal animationType="none" onRequestClose={onClose} statusBarTranslucent transparent visible>
      <GestureHandlerRootView style={styles.root}>
        <Sheet
          animationConfigs={animationConfigs}
          backdropComponent={Backdrop}
          backgroundStyle={{ backgroundColor: colors.card, borderRadius: BKLIT_RADIUS.card + 4 }}
          bottomInset={layout.isRegularWidth ? 16 : 0}
          detached={layout.isRegularWidth}
          enablePanDownToClose
          handleIndicatorStyle={{ backgroundColor: colors.border }}
          maxDynamicContentSize={layout.height * 0.85}
          onClose={onClose}
          style={{ marginHorizontal: horizontalInset }}
        >
          <BottomSheetScrollView
            contentContainerStyle={{
              paddingBottom: Math.max(16, layout.insets.bottom + 8),
              paddingLeft: layout.isRegularWidth ? 0 : layout.insets.left,
              paddingRight: layout.isRegularWidth ? 0 : layout.insets.right,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            stickyHeaderIndices={hasHeader ? [0] : undefined}
          >
            {hasHeader ? (
              <View style={{ backgroundColor: colors.card }}>
                <View style={styles.header}>
                  {title ? (
                    <Text
                      ellipsizeMode="middle"
                      numberOfLines={1}
                      style={[styles.title, { color: colors.fg }]}
                    >
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text
                      ellipsizeMode="middle"
                      numberOfLines={1}
                      style={[styles.subtitle, { color: colors.muted }]}
                    >
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                <Hairline insetLeft={0} />
              </View>
            ) : null}
            {children}
          </BottomSheetScrollView>
        </Sheet>
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: BKLIT_SPACING.cardPad + 2,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
  },
})
