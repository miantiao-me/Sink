import { Stack } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { PairDeviceQRModal } from '@/components/session/pair-device-qr-modal'
import { AboutSection } from '@/components/settings/about-section'
import { AppearanceSection } from '@/components/settings/appearance-section'
import { InstancesSection } from '@/components/settings/instances-section'
import { LanguageSheet } from '@/components/settings/language-sheet'
import type { SavedInstance } from '@/lib/api/types'
import { useI18n } from '@/lib/i18n/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'

export default function SettingsScreen() {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const layout = useAdaptiveLayout()
  const [pairingInstance, setPairingInstance] = useState<SavedInstance | null>(null)
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false)

  const instancesSection = <InstancesSection onPairInstance={setPairingInstance} />
  const appearanceSection = <AppearanceSection onOpenLanguage={() => setLanguageSheetOpen(true)} />
  const aboutSection = <AboutSection />

  return (
    <>
      <Stack.Title large>{t('settings.title')}</Stack.Title>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        {layout.isRegularWidth ? (
          <View style={[styles.twoColGrid, { gap: layout.foldGap }]}>
            <View style={styles.gridCol}>
              {instancesSection}
              {aboutSection}
            </View>
            <View style={styles.gridCol}>{appearanceSection}</View>
          </View>
        ) : (
          <>
            {instancesSection}
            {appearanceSection}
            {aboutSection}
          </>
        )}
      </ScrollView>

      <PairDeviceQRModal instance={pairingInstance} onClose={() => setPairingInstance(null)} />

      <LanguageSheet onClose={() => setLanguageSheetOpen(false)} visible={languageSheetOpen} />
    </>
  )
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 10,
    paddingBottom: 40,
    gap: 20,
  },
  twoColGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gridCol: {
    flex: 1,
    gap: 20,
  },
})
