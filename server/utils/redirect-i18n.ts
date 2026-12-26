import { parseAcceptLanguage } from 'intl-parse-accept-language'
import type { H3Event } from 'nitro/h3'
import { getCookie, getHeader } from 'nitro/h3'

import { DEFAULT_LOCALE, type LocaleCode, matchSupportedLocale } from '#shared/config/locales'

interface RedirectTranslation {
  passwordTitle: string
  passwordLabel: string
  passwordPlaceholder: string
  passwordError: string
  continue: string
  unsafeTitle: string
  unsafeDesc: string
  goBack: string
}

export type RedirectLocale = LocaleCode

const REDIRECT_LOCALE_COOKIE = 'sink_i18n_redirected'

export const REDIRECT_TRANSLATIONS = {
  'ar-SA': {
    passwordTitle: 'كلمة المرور مطلوبة',
    passwordLabel: 'كلمة المرور',
    passwordPlaceholder: 'أدخل كلمة المرور',
    passwordError: 'كلمة المرور غير صحيحة',
    continue: 'متابعة',
    unsafeTitle: 'رابط قد يكون غير آمن',
    unsafeDesc: 'تم تمييز هذا الرابط بوصفه قد يكون غير آمن. تابع بحذر.',
    goBack: 'رجوع',
  },
  'de-DE': {
    passwordTitle: 'Passwort erforderlich',
    passwordLabel: 'Passwort',
    passwordPlaceholder: 'Passwort eingeben',
    passwordError: 'Falsches Passwort',
    continue: 'Weiter',
    unsafeTitle: 'Potenziell unsicherer Link',
    unsafeDesc: 'Dieser Link wurde als potenziell unsicher markiert. Gehen Sie mit Vorsicht vor.',
    goBack: 'Zurück',
  },
  'en-US': {
    passwordTitle: 'Password Required',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter password',
    passwordError: 'Incorrect password',
    continue: 'Continue',
    unsafeTitle: 'Potentially Unsafe Link',
    unsafeDesc: 'This link has been flagged as potentially unsafe. Proceed with caution.',
    goBack: 'Go Back',
  },
  'fr-FR': {
    passwordTitle: 'Mot de passe requis',
    passwordLabel: 'Mot de passe',
    passwordPlaceholder: 'Entrez le mot de passe',
    passwordError: 'Mot de passe incorrect',
    continue: 'Continuer',
    unsafeTitle: 'Lien potentiellement dangereux',
    unsafeDesc: 'Ce lien a été signalé comme potentiellement dangereux. Procédez avec prudence.',
    goBack: 'Retour',
  },
  'id-ID': {
    passwordTitle: 'Diperlukan Kata Sandi',
    passwordLabel: 'Kata Sandi',
    passwordPlaceholder: 'Masukkan kata sandi',
    passwordError: 'Kata sandi salah',
    continue: 'Lanjutkan',
    unsafeTitle: 'Tautan Berpotensi Tidak Aman',
    unsafeDesc: 'Tautan ini telah ditandai berpotensi tidak aman. Lanjutkan dengan hati-hati.',
    goBack: 'Kembali',
  },
  'it-IT': {
    passwordTitle: 'Password richiesta',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Inserisci la password',
    passwordError: 'Password errata',
    continue: 'Continua',
    unsafeTitle: 'Link potenzialmente non sicuro',
    unsafeDesc:
      'Questo link è stato contrassegnato come potenzialmente non sicuro. Procedi con cautela.',
    goBack: 'Indietro',
  },
  'ja-JP': {
    passwordTitle: 'パスワードが必要です',
    passwordLabel: 'パスワード',
    passwordPlaceholder: 'パスワードを入力',
    passwordError: 'パスワードが正しくありません',
    continue: '続行',
    unsafeTitle: '安全でない可能性のあるリンク',
    unsafeDesc: 'このリンクは安全でない可能性があるとマークされています。注意して進んでください。',
    goBack: '戻る',
  },
  'ko-KR': {
    passwordTitle: '비밀번호 필요',
    passwordLabel: '비밀번호',
    passwordPlaceholder: '비밀번호 입력',
    passwordError: '비밀번호가 올바르지 않습니다',
    continue: '계속',
    unsafeTitle: '안전하지 않을 수 있는 링크',
    unsafeDesc: '이 링크는 안전하지 않을 수 있는 것으로 표시되었습니다. 주의해서 진행하세요.',
    goBack: '돌아가기',
  },
  'pt-BR': {
    passwordTitle: 'Senha necessária',
    passwordLabel: 'Senha',
    passwordPlaceholder: 'Digite a senha',
    passwordError: 'Senha incorreta',
    continue: 'Continuar',
    unsafeTitle: 'Link potencialmente inseguro',
    unsafeDesc: 'Este link foi sinalizado como potencialmente inseguro. Prossiga com cuidado.',
    goBack: 'Voltar',
  },
  'pt-PT': {
    passwordTitle: 'Palavra-passe necessária',
    passwordLabel: 'Palavra-passe',
    passwordPlaceholder: 'Introduza a palavra-passe',
    passwordError: 'Palavra-passe incorreta',
    continue: 'Continuar',
    unsafeTitle: 'Ligação potencialmente insegura',
    unsafeDesc: 'Esta ligação foi assinalada como potencialmente insegura. Prossiga com cuidado.',
    goBack: 'Voltar',
  },
  'vi-VN': {
    passwordTitle: 'Yêu cầu mật khẩu',
    passwordLabel: 'Mật khẩu',
    passwordPlaceholder: 'Nhập mật khẩu',
    passwordError: 'Mật khẩu không đúng',
    continue: 'Tiếp tục',
    unsafeTitle: 'Liên kết có thể không an toàn',
    unsafeDesc: 'Liên kết này đã bị đánh dấu là có thể không an toàn. Hãy thận trọng khi tiếp tục.',
    goBack: 'Quay lại',
  },
  'zh-CN': {
    passwordTitle: '需要密码',
    passwordLabel: '密码',
    passwordPlaceholder: '请输入密码',
    passwordError: '密码错误',
    continue: '继续',
    unsafeTitle: '潜在不安全链接',
    unsafeDesc: '此链接已被标记为潜在不安全。请谨慎访问。',
    goBack: '返回',
  },
  'zh-TW': {
    passwordTitle: '需要密碼',
    passwordLabel: '密碼',
    passwordPlaceholder: '請輸入密碼',
    passwordError: '密碼錯誤',
    continue: '繼續',
    unsafeTitle: '潛在不安全連結',
    unsafeDesc: '此連結已被標記為潛在不安全。請謹慎訪問。',
    goBack: '返回',
  },
} as const satisfies Record<RedirectLocale, RedirectTranslation>

export function resolveRedirectLocale(event: H3Event): RedirectLocale {
  const cookieLocale = matchSupportedLocale(getCookie(event, REDIRECT_LOCALE_COOKIE))
  if (cookieLocale) return cookieLocale

  const header = getHeader(event, 'accept-language')
  if (!header) return DEFAULT_LOCALE

  for (const code of parseAcceptLanguage(header)) {
    const locale = matchSupportedLocale(code)
    if (locale) return locale
  }

  return DEFAULT_LOCALE
}
