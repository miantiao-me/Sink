import * as Haptics from 'expo-haptics'
import { Check, Languages } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'

import { ActionRow, BottomSheet, Hairline } from '@/components/ui'
import { APP_LOCALES, getAppLocaleLabelWithFlag } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

interface LanguageSheetProps {
  visible: boolean
  onClose: () => void
}

export function LanguageSheet({ visible, onClose }: LanguageSheetProps) {
  const { colors } = useAppTheme()
  const { preference, systemLocale, setPreference, t } = useI18n()

  return (
    <BottomSheet
      onClose={onClose}
      subtitle={t('settings.language_sheet_subtitle')}
      title={t('settings.language')}
      visible={visible}
    >
      <ActionRow
        icon={<Languages color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {})
          setPreference('auto')
          onClose()
        }}
        subtitle={getAppLocaleLabelWithFlag(systemLocale)}
        title={t('settings.language_system')}
        trailing={
          preference === 'auto' ? <Check color={colors.fg} size={16} strokeWidth={2.4} /> : null
        }
      />
      <Hairline />
      {APP_LOCALES.map((item, idx) => (
        <View key={item.code}>
          <ActionRow
            icon={<Text style={styles.localeFlag}>{item.emoji}</Text>}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {})
              setPreference(item.code)
              onClose()
            }}
            title={item.name}
            trailing={
              preference === item.code ? (
                <Check color={colors.fg} size={16} strokeWidth={2.4} />
              ) : null
            }
          />
          {idx < APP_LOCALES.length - 1 ? <Hairline /> : null}
        </View>
      ))}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  localeFlag: {
    fontSize: 16,
  },
})
