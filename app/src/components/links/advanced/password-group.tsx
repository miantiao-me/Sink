import { Eye, EyeOff } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { Hairline, ToggleRow } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { advancedStyles } from './accordion-section'

interface PasswordGroupProps {
  hasPassword: boolean
  passwordInput: string
  isEditing: boolean
  hadStoredPassword: boolean
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function PasswordGroup({
  hasPassword,
  passwordInput,
  isEditing,
  hadStoredPassword,
  onChange,
}: PasswordGroupProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const [showPassword, setShowPassword] = useState(false)

  return (
    <View style={advancedStyles.groupBody}>
      <ToggleRow
        onValueChange={(v) =>
          onChange(v ? { hasPassword: true } : { hasPassword: false, passwordInput: '' })
        }
        title={t('editor.require_password')}
        value={hasPassword}
      />
      {hasPassword ? (
        <>
          <Hairline />
          <View style={advancedStyles.stackedInput}>
            <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
              {t('editor.password')}
            </Text>
            <View style={styles.passwordInputRow}>
              <TextInput
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect={false}
                maxLength={128}
                onChangeText={(val) => onChange({ passwordInput: val })}
                placeholder={
                  isEditing && hadStoredPassword
                    ? t('editor.password_keep_placeholder')
                    : t('editor.password_placeholder')
                }
                placeholderTextColor={colors.subtle}
                secureTextEntry={!showPassword}
                style={[advancedStyles.input, advancedStyles.flex1, { color: colors.fg }]}
                textContentType="none"
                value={passwordInput}
              />
              <Pressable
                accessibilityLabel={
                  showPassword ? t('editor.hide_password') : t('editor.show_password')
                }
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeBtn}
              >
                {showPassword ? (
                  <EyeOff color={colors.muted} size={18} strokeWidth={1.9} />
                ) : (
                  <Eye color={colors.muted} size={18} strokeWidth={1.9} />
                )}
              </Pressable>
            </View>
          </View>
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eyeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
