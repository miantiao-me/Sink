import { CHART_PALETTES, type ChartPaletteId, getChartPalette } from '#shared/config/chart-palettes'
import { getLocaleLabelWithFlag, SUPPORTED_LOCALES } from '#shared/config/locales'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Kbd } from '@/components/ui/kbd'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import type { Translator } from '~/lib/i18n'
import {
  type ExtensionPreferences,
  type LocalePreference,
  type ThemePreference,
  updatePreferences,
} from '~/lib/storage'
import { useSystemColorScheme } from '~/lib/theme'

interface OptionsPreferencesCardProps {
  preferences: ExtensionPreferences
  t: Translator
}

function getThemeLabel(theme: ThemePreference, systemThemeLabel: string, t: Translator): string {
  switch (theme) {
    case 'light':
      return t('options.prefs.theme_light')
    case 'dark':
      return t('options.prefs.theme_dark')
    case 'system':
      return t('options.prefs.theme_system', { current: systemThemeLabel })
  }
}

function getLocaleLabel(locale: LocalePreference, t: Translator): string {
  if (locale === 'auto') return t('options.prefs.locale_auto')
  return getLocaleLabelWithFlag(locale)
}

export function OptionsPreferencesCard({ preferences, t }: OptionsPreferencesCardProps) {
  const systemTheme = useSystemColorScheme()
  const systemThemeLabel =
    systemTheme === 'dark' ? t('options.prefs.theme_dark') : t('options.prefs.theme_light')

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t('options.prefs.title')}</CardTitle>
        </CardHeader>
        <CardContent className="gap-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">{t('options.prefs.theme')}</span>
            <Select
              value={preferences.theme}
              onValueChange={(value) => {
                if (value) void updatePreferences({ theme: value as ThemePreference })
              }}
            >
              <SelectTrigger size="sm" className="min-w-[200px]">
                <SelectValue>
                  <span className="truncate">
                    {getThemeLabel(preferences.theme, systemThemeLabel, t)}
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">
                  {t('options.prefs.theme_system', { current: systemThemeLabel })}
                </SelectItem>
                <SelectItem value="light">{t('options.prefs.theme_light')}</SelectItem>
                <SelectItem value="dark">{t('options.prefs.theme_dark')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">{t('options.prefs.chart_palette')}</span>
            <Select
              value={preferences.chartPalette}
              onValueChange={(value) => {
                if (value) void updatePreferences({ chartPalette: value as ChartPaletteId })
              }}
            >
              <SelectTrigger size="sm" className="min-w-[200px]">
                <SelectValue>
                  {(() => {
                    const active = getChartPalette(preferences.chartPalette)
                    const swatches =
                      preferences.theme === 'dark' ||
                      (preferences.theme === 'system' && systemTheme === 'dark')
                        ? active.dark
                        : active.light
                    return (
                      <span className="flex items-center gap-2 truncate">
                        <span className="flex shrink-0 items-center gap-0.5" aria-hidden="true">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: swatches.chart1 }}
                          />
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: swatches.chart2 }}
                          />
                        </span>
                        <span className="truncate">{active.name}</span>
                      </span>
                    )
                  })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CHART_PALETTES.map((palette) => {
                  const isDark =
                    preferences.theme === 'dark' ||
                    (preferences.theme === 'system' && systemTheme === 'dark')
                  const swatches = isDark ? palette.dark : palette.light
                  return (
                    <SelectItem key={palette.id} value={palette.id}>
                      <span className="flex items-center gap-2">
                        <span className="flex shrink-0 items-center gap-0.5" aria-hidden="true">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: swatches.chart1 }}
                          />
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: swatches.chart2 }}
                          />
                        </span>
                        <span>{palette.name}</span>
                      </span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">{t('options.prefs.locale')}</span>
            <Select
              value={preferences.locale}
              onValueChange={(value) => {
                if (value) void updatePreferences({ locale: value as LocalePreference })
              }}
            >
              <SelectTrigger size="sm" className="min-w-[200px]">
                <SelectValue>
                  <span className="truncate">{getLocaleLabel(preferences.locale, t)}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{t('options.prefs.locale_auto')}</SelectItem>
                {SUPPORTED_LOCALES.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true">{item.emoji}</span>
                      <span>{item.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <label htmlFor="pref-auto-copy" className="text-sm font-medium">
                {t('options.prefs.auto_copy')}
              </label>
              <span className="text-xs text-muted-foreground">
                {t('options.prefs.auto_copy_desc')}
              </span>
            </div>
            <Switch
              id="pref-auto-copy"
              checked={preferences.autoCopyOnCreate}
              onCheckedChange={(checked) => {
                void updatePreferences({ autoCopyOnCreate: checked })
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('options.shortcuts.title')}</CardTitle>
          <CardDescription>{t('options.shortcuts.hint')}</CardDescription>
        </CardHeader>
        <CardContent className="gap-2.5">
          <div className="flex items-center justify-between text-sm">
            <span>{t('options.shortcuts.quick_shorten')}</span>
            <div className="flex items-center gap-1">
              <Kbd>Alt</Kbd>
              <Kbd>Shift</Kbd>
              <Kbd>S</Kbd>
            </div>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>{t('options.shortcuts.open_sidepanel')}</span>
            <div className="flex items-center gap-1">
              <Kbd>Alt</Kbd>
              <Kbd>Shift</Kbd>
              <Kbd>L</Kbd>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
