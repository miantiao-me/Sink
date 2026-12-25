import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import * as Haptics from 'expo-haptics'
import { AlertTriangle } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'

import { Hairline, ToggleRow } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { formatDetailTimestamp } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { advancedStyles } from './accordion-section'

const EXPIRATION_PRESETS: readonly { label: string; hours: number }[] = [
  { label: '24h', hours: 24 },
  { label: '7d', hours: 24 * 7 },
  { label: '30d', hours: 24 * 30 },
  { label: '1y', hours: 24 * 365 },
]

interface ExpirationGroupProps {
  hasExpiration: boolean
  expirationDate: Date
  expSec: number
  isExpirationPast: boolean
  mountNow: Date
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function ExpirationGroup({
  hasExpiration,
  expirationDate,
  expSec,
  isExpirationPast,
  mountNow,
  onChange,
}: ExpirationGroupProps) {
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
      onChange({ expirationDate: selectedDate })
      return
    }
    if (selectedDate) onChange({ expirationDate: selectedDate })
  }

  return (
    <View style={advancedStyles.groupBody}>
      <ToggleRow
        onValueChange={(v) => {
          if (v && expSec <= Math.floor(Date.now() / 1000)) {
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
            {EXPIRATION_PRESETS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {})
                  onChange({
                    expirationDate: new Date(Date.now() + preset.hours * 3600_000),
                  })
                }}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.presetText, { color: colors.fg }]}>+{preset.label}</Text>
              </Pressable>
            ))}
          </View>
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
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingBottom: 12,
  },
  presetChip: {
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
