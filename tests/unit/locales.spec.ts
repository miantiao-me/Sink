import { describe, expect, it } from 'vite-plus/test'

import {
  DEFAULT_LOCALE,
  getLocaleDirection,
  getLocaleLabelWithFlag,
  getLocaleName,
  matchSupportedLocale,
  SUPPORTED_LOCALES,
} from '#shared/config/locales'

import { REDIRECT_TRANSLATIONS } from '../../server/utils/redirect-i18n'

describe('canonical 13-locale registry', () => {
  it('exposes regional BCP-47 tags with flag emojis across all 13 locales', () => {
    expect(SUPPORTED_LOCALES.map((item) => item.code)).toEqual([
      'en-US',
      'zh-CN',
      'zh-TW',
      'ja-JP',
      'ko-KR',
      'de-DE',
      'fr-FR',
      'id-ID',
      'it-IT',
      'pt-BR',
      'pt-PT',
      'vi-VN',
      'ar-SA',
    ])
    expect(DEFAULT_LOCALE).toBe('en-US')
    expect(getLocaleName('zh-CN')).toBe('简体中文')
    expect(getLocaleName('zh-TW')).toBe('繁體中文')
    expect(getLocaleLabelWithFlag('ja-JP')).toBe('🇯🇵 日本語')
  })

  it('matches canonical, script, and short locale tags cleanly', () => {
    expect(matchSupportedLocale('en')).toBe('en-US')
    expect(matchSupportedLocale('en-GB')).toBe('en-US')
    expect(matchSupportedLocale('zh-CN')).toBe('zh-CN')
    expect(matchSupportedLocale('zh_CN')).toBe('zh-CN')
    expect(matchSupportedLocale('zh-Hans')).toBe('zh-CN')
    expect(matchSupportedLocale('zh-TW')).toBe('zh-TW')
    expect(matchSupportedLocale('zh-Hant')).toBe('zh-TW')
    expect(matchSupportedLocale('zh-HK')).toBe('zh-TW')
    expect(matchSupportedLocale('zh-MO')).toBe('zh-TW')
    expect(matchSupportedLocale('ja')).toBe('ja-JP')
    expect(matchSupportedLocale('ja-JP')).toBe('ja-JP')
    expect(matchSupportedLocale('ko')).toBe('ko-KR')
    expect(matchSupportedLocale('de')).toBe('de-DE')
    expect(matchSupportedLocale('fr-CA')).toBe('fr-FR')
    expect(matchSupportedLocale('id')).toBe('id-ID')
    expect(matchSupportedLocale('it')).toBe('it-IT')
    expect(matchSupportedLocale('pt')).toBe('pt-BR')
    expect(matchSupportedLocale('pt-BR')).toBe('pt-BR')
    expect(matchSupportedLocale('pt-PT')).toBe('pt-PT')
    expect(matchSupportedLocale('vi')).toBe('vi-VN')
    expect(matchSupportedLocale('ar')).toBe('ar-SA')
    expect(matchSupportedLocale('ar-EG')).toBe('ar-SA')
    expect(matchSupportedLocale('es-ES')).toBeUndefined()
  })

  it('resolves the text direction of a locale', () => {
    expect(getLocaleDirection('ar-SA')).toBe('rtl')
    expect(getLocaleDirection('en-US')).toBe('ltr')
    expect(getLocaleDirection(undefined)).toBe('ltr')
  })

  it('provides redirect interstitial translations for every supported locale', () => {
    for (const { code } of SUPPORTED_LOCALES) {
      const entry = REDIRECT_TRANSLATIONS[code]
      expect(entry.passwordTitle.length).toBeGreaterThan(0)
      expect(entry.unsafeTitle.length).toBeGreaterThan(0)
    }
  })
})
