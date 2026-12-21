import { useMemo } from 'react'

import { EN_MESSAGES, type MessageKey } from './locales/en'
import { ZH_CN_MESSAGES } from './locales/zh-CN'
import type { LocalePreference } from './storage'

export type { MessageKey }
export type SupportedLocale = 'en' | 'zh-CN'
export type Translator = (key: MessageKey, vars?: Record<string, string | number>) => string

const MESSAGES: Record<SupportedLocale, Record<MessageKey, string>> = {
  en: EN_MESSAGES,
  'zh-CN': ZH_CN_MESSAGES,
}

export function resolveLocale(preference: LocalePreference = 'auto'): SupportedLocale {
  if (preference === 'en' || preference === 'zh-CN') return preference
  const raw =
    (typeof browser !== 'undefined' && browser.i18n?.getUILanguage?.()) ||
    (typeof navigator !== 'undefined' ? navigator.language : 'en')
  return raw.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

export function translate(
  locale: SupportedLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  let text = MESSAGES[locale][key] ?? EN_MESSAGES[key]
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}

export function useI18n(preference: LocalePreference): {
  locale: SupportedLocale
  t: Translator
} {
  return useMemo(() => {
    const locale = resolveLocale(preference)
    return {
      locale,
      t: (key, vars) => translate(locale, key, vars),
    }
  }, [preference])
}
