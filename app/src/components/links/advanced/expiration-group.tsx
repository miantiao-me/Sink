import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import * as Haptics from 'expo-haptics'
import { AlertTriangle } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { Hairline, ToggleRow } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { formatDetailTimestamp } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { durationUnits, presets, type DurationUnit } from '../../../../../shared/utils/expiration'
import { advancedStyles } from './accordion-section'

interface ExpirationGroupProps {
  fields: LinkEditorFields
  mountNow: Date
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function ExpirationGroup({ fields, mountNow, onChange }: ExpirationGroupProps) {
  const { hasExpiration, expirationDate, duration } = fields
  const expSec = Math.floor(expirationDate.getTime() / 1000)
  const isExpirationPast = !duration && expirationDate <= mountNow
  const { colors, isDark } = useAppTheme()
  const { t } = useI18n()
  const [androidPickerMode, setAndroidPickerMode] = useState<'date' | 'time' | null>(null)

  const minDateProp = useMemo(
    () => (isExpirationPast ? undefined : mountNow),
    [isExpirationPast, mountNow],
  )

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setAndroidPickerMode(null)
      if (event.type !== 'set' || !selectedDate) return
      onChange({ duration: undefined, expirationDate: selectedDate })
      return
    }
    if (selectedDate) onChange({ duration: undefined, expirationDate: selectedDate })
  }

  return (
    <View style={advancedStyles.groupBody}>
      <ToggleRow
        onValueChange={(v) => {
          if (v && !duration && expSec <= Math.floor(Date.now() / 1000)) {
            onChange({
              hasExpiration: true,
              expirationDate: new Date(Date.now() + 7 * 86_400_000),
            })
          } else {
            onChange({ hasExpiration: v })
          }
        }}
        title={t('editor.expire_auto')}
        value={hasExpiration}
      />
      {hasExpiration ? (
        <>
          {isExpirationPast ? (
            <View
              style={[
                styles.expiredNotice,
                {
                  backgroundColor: colors.warningBg,
                  borderColor: colors.warning,
                },
              ]}
            >
              <AlertTriangle color={colors.warning} size={14} strokeWidth={2.2} />
              <Text style={[styles.expiredNoticeText, { color: colors.fg }]}>
                {t('editor.expired_notice')}
              </Text>
            </View>
          ) : null}
          <View style={styles.presetRow}>
            {(Object.keys(presets) as (keyof typeof presets)[]).map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: duration === key }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {})
                  onChange({ duration: key })
                }}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: duration === key ? colors.primary : colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: duration === key ? colors.primaryFg : colors.fg },
                  ]}
                >
                  +{key}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.presetRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange({ duration: { amount: 1, unit: 'hours' } })}
              style={[
                styles.datePill,
                {
                  backgroundColor:
                    typeof duration === 'object' ? colors.primary : colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={{ color: typeof duration === 'object' ? colors.primaryFg : colors.fg }}>
                {t('editor.exp_custom')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange({ duration: undefined })}
              style={[
                styles.datePill,
                {
                  backgroundColor: !duration ? colors.primary : colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={{ color: !duration ? colors.primaryFg : colors.fg }}>
                {t('editor.date')} · {t('editor.time')}
              </Text>
            </Pressable>
          </View>
          {typeof duration === 'object' ? (
            <View style={styles.presetRow}>
              <TextInput
                keyboardType="number-pad"
                maxLength={5}
                accessibilityLabel={t('editor.exp_custom')}
                style={[styles.datePill, { color: colors.fg, borderColor: colors.border }]}
                value={String(duration.amount || '')}
                onChangeText={(text) =>
                  onChange({
                    duration: {
                      ...duration,
                      amount: Math.min(36500, Number(text.replace(/[^0-9]/g, ''))),
                    },
                  })
                }
              />
              {(Object.keys(durationUnits) as DurationUnit[]).map((unit) => (
                <Pressable
                  key={unit}
                  accessibilityRole="button"
                  onPress={() => onChange({ duration: { ...duration, unit } })}
                  style={[
                    styles.presetChip,
                    {
                      borderColor: colors.border,
                      backgroundColor:
                        unit === duration.unit ? colors.primary : colors.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: unit === duration.unit ? colors.primaryFg : colors.fg },
                    ]}
                  >
                    {t(`editor.${unit}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {!duration ? (
            <>
              <Hairline />
              {Platform.OS === 'ios' ? (
                <View style={styles.iosDateRow}>
                  <Text style={[styles.subLabel, { color: colors.fg }]}>{t('detail.expires')}</Text>
                  <DateTimePicker
                    display="compact"
                    minimumDate={minDateProp}
                    mode="datetime"
                    onChange={handleDateChange}
                    themeVariant={isDark ? 'dark' : 'light'}
                    value={expirationDate}
                  />
                </View>
              ) : (
                <View style={styles.androidDateRow}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.subValue,
                      {
                        color: isExpirationPast ? colors.negative : colors.muted,
                      },
                    ]}
                  >
                    {formatDetailTimestamp(expSec)}
                  </Text>
                  <View style={styles.androidDateBtns}>
                    {(['date', 'time'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        onPress={() => setAndroidPickerMode(mode)}
                        style={[
                          styles.datePill,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.datePillText, { color: colors.fg }]}>
                          {mode === 'date' ? t('editor.date') : t('editor.time')}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {androidPickerMode ? (
                    <DateTimePicker
                      minimumDate={androidPickerMode === 'date' ? minDateProp : undefined}
                      mode={androidPickerMode}
                      onChange={handleDateChange}
                      value={expirationDate}
                    />
                  ) : null}
                </View>
              )}
            </>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  expiredNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: BKLIT_SPACING.cardPad,
    marginBottom: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  expiredNoticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  presetRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingBottom: 12,
  },
  presetChip: {
    minWidth: 44,
    flex: 1,
    minHeight: 34,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  iosDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 10,
  },
  androidDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 10,
  },
  androidDateBtns: { flexDirection: 'row', gap: 6 },
  datePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  datePillText: { fontSize: 12, fontWeight: '600' },
  subLabel: { fontSize: 15, fontWeight: '500' },
  subValue: { fontSize: 13, flex: 1, fontVariant: ['tabular-nums'] },
})
