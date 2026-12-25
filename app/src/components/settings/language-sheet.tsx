import * as Haptics from 'expo-haptics'
import { Check } from 'lucide-react-native'
import { View } from 'react-native'

import { ActionRow, BottomSheet, Hairline } from '@/components/ui'
import { APP_LOCALES, getAppLocaleMeta } from '@/lib/i18n'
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
        onPress={() => {
          Haptics.selectionAsync().catch(() => {})
          setPreference('auto')
          onClose()
        }}
        subtitle={getAppLocaleMeta(systemLocale).name}
        title={t('settings.language_system')}
        trailing={
          preference === 'auto' ? <Check color={colors.fg} size={16} strokeWidth={2.4} /> : null
        }
      />
      <Hairline />
      {APP_LOCALES.map((item, idx) => (
        <View key={item.code}>
          <ActionRow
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
