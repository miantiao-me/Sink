import { ChevronDown, ChevronRight } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { Hairline, MONO_FONT } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

interface CfAccessFieldsProps {
  open: boolean
  onToggleOpen: () => void
  clientId: string
  clientSecret: string
  showSecret: boolean
  onChangeClientId: (value: string) => void
  onChangeClientSecret: (value: string) => void
}

export function CfAccessFields({
  open,
  onToggleOpen,
  clientId,
  clientSecret,
  showSecret,
  onChangeClientId,
  onChangeClientSecret,
}: CfAccessFieldsProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggleOpen}
        style={styles.accessHeader}
      >
        <Text style={[styles.fieldLabel, { color: colors.muted }]}>
          {t('connect.cf_access_title')}
        </Text>
        {open ? (
          <ChevronDown color={colors.muted} size={16} strokeWidth={2} />
        ) : (
          <ChevronRight color={colors.muted} size={16} strokeWidth={2} />
        )}
      </Pressable>

      {open ? (
        <>
          <View style={styles.stackedField}>
            <Text style={[styles.helperText, { color: colors.muted }]}>
              {t('connect.cf_access_hint')}
            </Text>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>
              {t('connect.cf_access_client_id')}
            </Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={onChangeClientId}
              placeholder="xxxxxxxx.access"
              placeholderTextColor={colors.subtle}
              style={[styles.input, { color: colors.fg }]}
              value={clientId}
            />
          </View>
          <Hairline insetLeft={BKLIT_SPACING.cardPad} />
          <View style={styles.stackedField}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>
              {t('connect.cf_access_client_secret')}
            </Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={onChangeClientSecret}
              placeholder="••••••••"
              placeholderTextColor={colors.subtle}
              secureTextEntry={!showSecret}
              style={[styles.input, { color: colors.fg }]}
              value={clientSecret}
            />
          </View>
        </>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  accessHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    minHeight: 48,
  },
  stackedField: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  input: {
    minHeight: 40,
    fontSize: 15,
    fontFamily: MONO_FONT,
    paddingVertical: 4,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
  },
})
