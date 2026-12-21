import * as Haptics from 'expo-haptics'
import { Check, Languages } from 'lucide-react-native'
import { useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Area, AreaChart } from '@/components/charts'
import {
  ActionRow,
  BklitCard,
  Hairline,
  SectionLabel,
  SlidingSegmentedControl,
  type SegmentOption,
} from '@/components/ui'
import { getAppLocaleLabelWithFlag } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import {
  BKLIT_PALETTES,
  BKLIT_RADIUS,
  BKLIT_SPACING,
  type AppearanceMode,
} from '@/lib/theme/tokens'

const PALETTE_ROWS = [BKLIT_PALETTES.slice(0, 3), BKLIT_PALETTES.slice(3, 6)] as const

const PREVIEW_POINTS = [
  { date: new Date(2026, 0, 1), visits: 18, visitors: 11 },
  { date: new Date(2026, 0, 2), visits: 34, visitors: 22 },
  { date: new Date(2026, 0, 3), visits: 28, visitors: 19 },
  { date: new Date(2026, 0, 4), visits: 52, visitors: 35 },
  { date: new Date(2026, 0, 5), visits: 44, visitors: 30 },
  { date: new Date(2026, 0, 6), visits: 68, visitors: 47 },
  { date: new Date(2026, 0, 7), visits: 61, visitors: 42 },
]

interface AppearanceSectionProps {
  onOpenLanguage: () => void
}

export function AppearanceSection({ onOpenLanguage }: AppearanceSectionProps) {
  const { colors, chartTheme, appearance, scheme, paletteId, setAppearance, setPaletteId } =
    useAppTheme()
  const { preference: localePreference, systemLocale, t } = useI18n()

  const appearanceOptions = useMemo<readonly SegmentOption<AppearanceMode>[]>(
    () => [
      { value: 'system', label: t('settings.theme_system') },
      { value: 'light', label: t('settings.theme_light') },
      { value: 'dark', label: t('settings.theme_dark') },
    ],
    [t],
  )

  const activeLanguageLabel =
    localePreference === 'auto'
      ? t('settings.language_system_current', {
          name: getAppLocaleLabelWithFlag(systemLocale),
        })
      : getAppLocaleLabelWithFlag(localePreference)

  const activePaletteName = useMemo(
    () => BKLIT_PALETTES.find((p) => p.id === paletteId)?.name ?? 'Sink Default',
    [paletteId],
  )

  return (
    <View>
      <SectionLabel>{t('settings.appearance')}</SectionLabel>
      <BklitCard>
        <View style={styles.appearanceBlock}>
          <Text style={[styles.blockTitle, { color: colors.fg }]}>{t('settings.theme')}</Text>
          <SlidingSegmentedControl
            onChange={setAppearance}
            options={appearanceOptions}
            size="sm"
            value={appearance}
          />
        </View>

        <Hairline insetLeft={0} />

        <ActionRow
          icon={<Languages color={colors.fg} size={15} strokeWidth={2} />}
          onPress={onOpenLanguage}
          showChevron
          title={t('settings.language')}
          trailing={
            <Text style={[styles.paletteActiveName, { color: colors.muted }]}>
              {activeLanguageLabel}
            </Text>
          }
        />

        <Hairline insetLeft={0} />

        <View style={styles.paletteSection}>
          <View style={styles.paletteHeader}>
            <Text style={[styles.blockTitle, { color: colors.fg }]}>
              {t('settings.chart_palette')}
            </Text>
            <Text style={[styles.paletteActiveName, { color: colors.muted }]}>
              {activePaletteName}
            </Text>
          </View>

          <View
            pointerEvents="none"
            style={[
              styles.previewCanvasWrap,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
              },
            ]}
          >
            <AreaChart
              data={PREVIEW_POINTS}
              height={72}
              margin={{ top: 10, right: 6, bottom: 6, left: 6 }}
              theme={chartTheme}
            >
              <Area dataKey="visits" fillOpacity={0.18} strokeWidth={2} />
              <Area dataKey="visitors" fillOpacity={0.08} strokeWidth={1.5} />
            </AreaChart>
          </View>

          <View style={styles.paletteGrid}>
            {PALETTE_ROWS.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.paletteRow}>
                {row.map((palette) => {
                  const active = palette.id === paletteId
                  const swatches = scheme === 'dark' ? palette.dark : palette.light
                  return (
                    <Pressable
                      key={palette.id}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {})
                        setPaletteId(palette.id)
                      }}
                      style={({ pressed }) => [
                        styles.paletteTile,
                        {
                          backgroundColor: active ? colors.surfaceMuted : 'transparent',
                          borderColor: active ? colors.fg : colors.border,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}
                    >
                      <View style={styles.tileTop}>
                        <View style={styles.swatches}>
                          {swatches.slice(0, 3).map((hex, i) => (
                            <View
                              key={`${palette.id}-${i}`}
                              style={[
                                styles.swatchDot,
                                {
                                  backgroundColor: hex,
                                  borderColor: colors.border,
                                },
                              ]}
                            />
                          ))}
                        </View>
                        {active ? <Check color={colors.fg} size={13} strokeWidth={2.5} /> : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.paletteName,
                          {
                            color: colors.fg,
                            fontWeight: active ? '600' : '500',
                          },
                        ]}
                      >
                        {palette.name}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </View>
        </View>
      </BklitCard>
    </View>
  )
}

const styles = StyleSheet.create({
  appearanceBlock: {
    padding: BKLIT_SPACING.cardPad,
    gap: 10,
  },
  paletteSection: {
    padding: BKLIT_SPACING.cardPad,
    gap: 12,
  },
  paletteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  blockTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  paletteActiveName: {
    fontSize: 13,
    fontWeight: '500',
  },
  previewCanvasWrap: {
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  paletteGrid: {
    gap: 8,
  },
  paletteRow: {
    flexDirection: 'row',
    gap: 8,
  },
  paletteTile: {
    flex: 1,
    minHeight: 58,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 8,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  swatches: {
    flexDirection: 'row',
    gap: 4,
  },
  swatchDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  paletteName: {
    fontSize: 12,
    letterSpacing: -0.1,
  },
})
