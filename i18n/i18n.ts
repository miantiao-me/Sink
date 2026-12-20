import localeConfig from './config.json'

export interface SinkLocale {
  code: string
  emoji: string
  name: string
  files: string[]
}

export const localeModules = localeConfig.modules

function localeFiles(code: string): string[] {
  return localeConfig.modules.map((module) => `${code}/${module}.json`)
}

const locales: SinkLocale[] = localeConfig.locales.map((locale) => ({
  ...locale,
  files: localeFiles(locale.code),
}))

export const currentLocales = [...locales].sort((a, b) => a.code.localeCompare(b.code))
