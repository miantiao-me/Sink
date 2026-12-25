import {
  CHART_PALETTES,
  type ChartPaletteDefinition,
  type ChartPaletteId,
  getChartPalette,
} from '#shared/config/chart-palettes'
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

function PaletteOption({
  palette,
  isDark,
  truncate = false,
}: {
  palette: ChartPaletteDefinition
  isDark: boolean
  truncate?: boolean
}) {
  const swatches = isDark ? palette.dark : palette.light
  return (
    <span className={truncate ? 'flex items-center gap-2 truncate' : 'flex items-center gap-2'}>
      <span className="flex shrink-0 items-center gap-0.5" aria-hidden="true">
        {[swatches.chart1, swatches.chart2, swatches.chart3, swatches.chart4, swatches.chart5].map(
          (color, index) => (
            <span
              key={index}
              className="size-2.5 rounded-full"
              style={{ backgroundColor: color }}
            />
          ),
        )}
      </span>
      <span className={truncate ? 'truncate' : undefined}>{palette.name}</span>
    </span>
  )
}

export function OptionsPreferencesCard({ preferences, t }: OptionsPreferencesCardProps) {
  const systemTheme = useSystemColorScheme()
  const isDarkTheme =
    preferences.theme === 'dark' || (preferences.theme === 'system' && systemTheme === 'dark')
  const activePalette = getChartPalette(preferences.chartPalette)
  const systemThemeLabel =
    systemTheme === 'dark' ? t('options.prefs.theme_dark') : t('options.prefs.theme_light')

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>{t('options.prefs.title')}</CardTitle>
        </CardHeader>
        <CardContent className="gap-4">
          <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
            <span className="text-sm font-medium">{t('options.prefs.theme')}</span>
            <Select
              value={preferences.theme}
              onValueChange={(value) => {
                if (value) void updatePreferences({ theme: value as ThemePreference })
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0 min-[480px]:w-50">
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

          <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
            <span className="text-sm font-medium">{t('options.prefs.chart_palette')}</span>
            <Select
              value={preferences.chartPalette}
              onValueChange={(value) => {
                if (value) void updatePreferences({ chartPalette: value as ChartPaletteId })
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0 min-[480px]:w-50">
                <SelectValue>
                  <PaletteOption palette={activePalette} isDark={isDarkTheme} truncate />
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CHART_PALETTES.map((palette) => (
                  <SelectItem key={palette.id} value={palette.id}>
                    <PaletteOption palette={palette} isDark={isDarkTheme} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
            <span className="text-sm font-medium">{t('options.prefs.locale')}</span>
            <Select
              value={preferences.locale}
              onValueChange={(value) => {
                if (value) void updatePreferences({ locale: value as LocalePreference })
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0 min-[480px]:w-50">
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
            <label htmlFor="pref-quick-menu" className="text-sm font-medium">
              {t('options.prefs.quick_menu')}
            </label>
            <Switch
              id="pref-quick-menu"
              checked={preferences.quickShortenMenu}
              onCheckedChange={(checked) => void updatePreferences({ quickShortenMenu: checked })}
            />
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

      <Card size="sm">
        <CardHeader>
          <CardTitle>{t('options.shortcuts.title')}</CardTitle>
          <CardDescription>{t('options.shortcuts.hint')}</CardDescription>
        </CardHeader>
        <CardContent className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{t('options.shortcuts.quick_shorten')}</span>
            <div className="flex items-center gap-1">
              <Kbd>Alt</Kbd>
              <Kbd>Shift</Kbd>
              <Kbd>S</Kbd>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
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
