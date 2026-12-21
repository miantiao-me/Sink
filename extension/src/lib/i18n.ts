import { useMemo } from 'react'

import {
  DEFAULT_LOCALE,
  type LocaleCode,
  matchSupportedLocale,
  SUPPORTED_LOCALES,
} from '#shared/config/locales'

import deDeMessages from './locales/de-DE.json'
import enUsMessages from './locales/en-US.json'
import frFrMessages from './locales/fr-FR.json'
import idIdMessages from './locales/id-ID.json'
import itItMessages from './locales/it-IT.json'
import jaJpMessages from './locales/ja-JP.json'
import koKrMessages from './locales/ko-KR.json'
import ptBrMessages from './locales/pt-BR.json'
import ptPtMessages from './locales/pt-PT.json'
import viVnMessages from './locales/vi-VN.json'
import zhCnMessages from './locales/zh-CN.json'
import zhTwMessages from './locales/zh-TW.json'
import type { LocalePreference } from './storage'

export type MessageKey = keyof typeof enUsMessages
export type SupportedLocale = LocaleCode
export type Translator = (key: MessageKey, vars?: Record<string, string | number>) => string

export { SUPPORTED_LOCALES }

const MESSAGES: Record<SupportedLocale, Record<MessageKey, string>> = {
  'de-DE': deDeMessages,
  'en-US': enUsMessages,
  'fr-FR': frFrMessages,
  'id-ID': idIdMessages,
  'it-IT': itItMessages,
  'ja-JP': jaJpMessages,
  'ko-KR': koKrMessages,
  'pt-BR': ptBrMessages,
  'pt-PT': ptPtMessages,
  'vi-VN': viVnMessages,
  'zh-CN': zhCnMessages,
  'zh-TW': zhTwMessages,
}

export function normalizeLocalePreference(raw?: string | null): LocalePreference {
  if (!raw || raw === 'auto') return 'auto'
  return matchSupportedLocale(raw) ?? 'auto'
}

export function resolveLocale(preference: LocalePreference | string = 'auto'): SupportedLocale {
  if (preference !== 'auto') {
    const matched = matchSupportedLocale(preference)
    if (matched) return matched
  }
  const raw =
    (typeof browser !== 'undefined' && browser.i18n?.getUILanguage?.()) ||
    (typeof navigator !== 'undefined' ? navigator.language : DEFAULT_LOCALE)
  return matchSupportedLocale(raw) ?? DEFAULT_LOCALE
}

export function translate(
  locale: SupportedLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  let text = MESSAGES[locale][key] ?? enUsMessages[key]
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
