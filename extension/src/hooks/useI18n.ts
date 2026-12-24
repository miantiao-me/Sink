import { useMemo } from 'react'

import type { LocaleCode } from '#shared/config/locales'
import { resolveLocale, translate, type Translator } from '~/lib/i18n'
import type { LocalePreference } from '~/lib/storage'

export function useI18n(preference: LocalePreference): { locale: LocaleCode; t: Translator } {
  return useMemo(() => {
    const locale = resolveLocale(preference)
    return {
      locale,
      t: (key, vars) => translate(locale, key, vars),
    }
  }, [preference])
}
