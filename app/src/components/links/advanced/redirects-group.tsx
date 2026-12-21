import { Plus, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { Hairline, MONO_FONT } from '@/components/ui'
import type { GeoRedirectEntry, LinkEditorFields } from '@/lib/api/payload'
import { countryFlag } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { CountryPickerModal } from '../country-picker-modal'
import { advancedStyles } from './accordion-section'

interface RedirectsGroupProps {
  apple: string
  google: string
  geoEntries: GeoRedirectEntry[]
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function RedirectsGroup({ apple, google, geoEntries, onChange }: RedirectsGroupProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const [countryPickerIndex, setCountryPickerIndex] = useState<number | null>(null)

  const updateGeoEntry = (index: number, patch: Partial<GeoRedirectEntry>) => {
    const next = geoEntries.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    onChange({ geoEntries: next })
  }

  const removeGeoEntry = (index: number) => {
    onChange({
      geoEntries: geoEntries.filter((_, idx) => idx !== index),
    })
  }

  const addGeoEntry = () => {
    onChange({
      geoEntries: [...geoEntries, { country: '', url: '' }],
    })
  }

  return (
    <>
      <View style={advancedStyles.groupBody}>
        <View style={advancedStyles.stackedInput}>
          <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
            {t('editor.app_store_ios')}
          </Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={(val) => onChange({ apple: val })}
            placeholder="https://apps.apple.com/..."
            placeholderTextColor={colors.subtle}
            style={[advancedStyles.input, advancedStyles.mono, { color: colors.fg }]}
            value={apple}
          />
        </View>
        <Hairline />
        <View style={advancedStyles.stackedInput}>
          <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
            {t('editor.google_play_android')}
          </Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={(val) => onChange({ google: val })}
            placeholder="https://play.google.com/..."
            placeholderTextColor={colors.subtle}
            style={[advancedStyles.input, advancedStyles.mono, { color: colors.fg }]}
            value={google}
          />
        </View>
        <Hairline />

        <View style={styles.geoSection}>
          <View style={advancedStyles.labelWithAction}>
            <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
              {t('editor.geo_redirects')}
            </Text>
            <Pressable
              hitSlop={6}
              onPress={addGeoEntry}
              style={({ pressed }) => [
                advancedStyles.uploadBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Plus color={colors.fg} size={13} strokeWidth={2.2} />
              <Text style={[advancedStyles.uploadLabel, { color: colors.fg }]}>
                {t('editor.add_rule')}
              </Text>
            </Pressable>
          </View>

          {geoEntries.length === 0 ? (
            <Text style={[advancedStyles.helperText, { color: colors.subtle }]}>
              {t('editor.geo_empty')}
            </Text>
          ) : (
            geoEntries.map((entry, idx) => (
              <View key={`${entry.country || 'row'}-${idx}`} style={styles.geoRow}>
                <Pressable
                  accessibilityLabel={t('editor.pick_country')}
                  accessibilityRole="button"
                  hitSlop={4}
                  onPress={() => setCountryPickerIndex(idx)}
                  style={[
                    styles.geoCodeBox,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={styles.geoFlag}>
                    {entry.country.trim().length === 2 ? countryFlag(entry.country) : '🌐'}
                  </Text>
                  <Text
                    style={[
                      styles.geoCodeText,
                      {
                        color: entry.country ? colors.fg : colors.subtle,
                      },
                    ]}
                  >
                    {entry.country || 'ISO'}
                  </Text>
                </Pressable>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  onChangeText={(val) => updateGeoEntry(idx, { url: val })}
                  placeholder="https://regional.example.com"
                  placeholderTextColor={colors.subtle}
                  style={[
                    styles.geoUrlInput,
                    {
                      color: colors.fg,
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                  value={entry.url}
                />
                <Pressable
                  accessibilityLabel={t('editor.remove_geo_rule')}
                  hitSlop={8}
                  onPress={() => removeGeoEntry(idx)}
                  style={styles.geoRemoveBtn}
                >
                  <Trash2 color={colors.negative} size={16} strokeWidth={2} />
                </Pressable>
              </View>
            ))
          )}
        </View>
      </View>

      <CountryPickerModal
        onClose={() => setCountryPickerIndex(null)}
        onSelect={(code) => {
          if (countryPickerIndex !== null) {
            updateGeoEntry(countryPickerIndex, { country: code })
          }
        }}
        selectedCode={
          countryPickerIndex !== null ? geoEntries[countryPickerIndex]?.country : undefined
        }
        visible={countryPickerIndex !== null}
      />
    </>
  )
}

const styles = StyleSheet.create({
  geoSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    gap: 10,
  },
  geoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  geoCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 74,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  geoFlag: { fontSize: 14 },
  geoCodeText: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '600',
  },
  geoUrlInput: {
    flex: 1,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  geoRemoveBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
