import { matchFont, type SkFont } from '@shopify/react-native-skia'
import { useContext, useMemo, type Context, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { type AppLocale } from '@/lib/i18n'

// Skia draws glyphs from a single typeface without native Text's font fallback.
const families: Partial<Record<AppLocale, string>> =
  Platform.OS === 'ios'
    ? {
        'zh-CN': 'PingFang SC',
        'zh-TW': 'PingFang TC',
        'ja-JP': 'Hiragino Sans',
        'ko-KR': 'Apple SD Gothic Neo',
      }
    : {
        'zh-CN': 'Noto Sans CJK SC',
        'zh-TW': 'Noto Sans CJK TC',
        'ja-JP': 'Noto Sans CJK JP',
        'ko-KR': 'Noto Sans CJK KR',
      }

// RingCenter and LiveTooltip use private fonts, so keep their labels numeric.
export function needsChartFont(locale: AppLocale) {
  return Boolean(families[locale])
}

export function ChartText<T extends { fonts: object }>({
  context: Provider,
  locale,
  children,
}: {
  context: Context<T | null>
  locale: AppLocale
  children: ReactNode
}) {
  const chart = useContext(Provider)
  const fontFamily = families[locale]
  const fonts = chart?.fonts
  const localized = useMemo(() => {
    if (!fontFamily || !fonts) return null
    return Object.fromEntries(
      Object.entries<SkFont>(fonts as Record<string, SkFont>).map(([key, font]) => [
        key,
        matchFont({
          fontFamily,
          fontSize: font.getSize(),
          fontWeight: key === 'tooltipStrong' ? '600' : '500',
        }),
      ]),
    )
  }, [fontFamily, fonts])
  if (!chart || !localized) return children
  return <Provider value={{ ...chart, fonts: localized }}>{children}</Provider>
}
