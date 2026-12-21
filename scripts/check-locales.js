import { readdir, readFile } from 'node:fs/promises'

const rootDir = new URL('../', import.meta.url)
const i18nDir = new URL('i18n/', rootDir)
const configPath = new URL('config.json', i18nDir)
const localesDir = new URL('locales/', i18nDir)
const extensionLocalesDir = new URL('extension/src/lib/locales/', rootDir)
const extensionManifestLocalesDir = new URL('extension/public/_locales/', rootDir)
const appLocalesDir = new URL('app/src/locales/', rootDir)
const sharedLocalesPath = new URL('shared/config/locales.ts', rootDir)
const appI18nIndexPath = new URL('app/src/lib/i18n/index.ts', rootDir)

const referenceLocale = 'en-US'
const referenceChromeLocale = 'en'
const placeholderPattern = /\{([^{}]+)\}/g
const errors = []

// Chrome/Firefox WebExtension `_locales` directories use 2-letter primary tags
// for single-variant languages and underscore regional tags for Chinese & Portuguese.
const CHROME_LOCALE_DIR_MAP = {
  'en-US': 'en',
  'zh-CN': 'zh_CN',
  'zh-TW': 'zh_TW',
  'ja-JP': 'ja',
  'ko-KR': 'ko',
  'de-DE': 'de',
  'fr-FR': 'fr',
  'id-ID': 'id',
  'it-IT': 'it',
  'pt-BR': 'pt_BR',
  'pt-PT': 'pt_PT',
  'vi-VN': 'vi',
}

function toChromeLocaleDir(code) {
  return CHROME_LOCALE_DIR_MAP[code] ?? code.replaceAll('-', '_')
}

function valueType(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function getLeafValues(value, filePath, prefix = '', leaves = new Map()) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value)

    if (entries.length > 0) {
      for (const [key, child] of entries)
        getLeafValues(child, filePath, prefix ? `${prefix}.${key}` : key, leaves)
      return leaves
    }
  }

  const valuePath = prefix ? `${filePath}:${prefix}` : filePath

  if (typeof value !== 'string') {
    errors.push(`${valuePath}: locale leaf must be a string, got ${valueType(value)}`)
    return leaves
  }

  leaves.set(prefix, value)
  return leaves
}

function getPlaceholders(value) {
  return [...value.matchAll(placeholderPattern)]
    .map((match) => match[1])
    .filter((name, index, names) => names.indexOf(name) === index)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

function formatSet(values) {
  return values.length > 0 ? values.join(', ') : '(none)'
}

function findDuplicates(values) {
  const seen = new Set()
  const duplicates = new Set()

  for (const value of values) {
    if (seen.has(value)) duplicates.add(value)
    seen.add(value)
  }

  return [...duplicates].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

function compareLeafMaps(referenceLeaves, leaves, filePath) {
  for (const key of referenceLeaves.keys()) {
    const keyPath = `${filePath}:${key}`

    if (!leaves.has(key)) {
      errors.push(`${keyPath}: key is missing`)
      continue
    }

    const expected = getPlaceholders(referenceLeaves.get(key))
    const actual = getPlaceholders(leaves.get(key))

    if (expected.join('\0') !== actual.join('\0')) {
      errors.push(
        `${keyPath}: placeholders differ; expected ${formatSet(expected)}, got ${formatSet(actual)}`,
      )
    }
  }

  for (const key of leaves.keys()) {
    if (!referenceLeaves.has(key)) errors.push(`${filePath}:${key}: unexpected key`)
  }
}

async function checkFlatJsonLocaleDir(dirUrl, label, configuredLocales) {
  const entries = await readdir(dirUrl, { withFileTypes: true })
  const fileNames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort()
  const fileNameSet = new Set(fileNames)
  const expectedFiles = configuredLocales.map((code) => `${code}.json`)
  const expectedFileSet = new Set(expectedFiles)

  for (const expected of expectedFiles) {
    if (!fileNameSet.has(expected))
      errors.push(`${label}/${expected}: configured locale file is missing`)
  }

  for (const fileName of fileNames) {
    if (!expectedFileSet.has(fileName)) errors.push(`${label}/${fileName}: unexpected locale file`)
  }

  const parsed = new Map()
  for (const fileName of fileNames) {
    const filePath = `${label}/${fileName}`
    try {
      const value = JSON.parse(await readFile(new URL(fileName, dirUrl), 'utf8'))
      parsed.set(fileName, getLeafValues(value, filePath))
    } catch (error) {
      errors.push(`${filePath}: invalid JSON (${error.message})`)
    }
  }

  const refLeaves = parsed.get(`${referenceLocale}.json`)
  if (refLeaves) {
    for (const [fileName, leaves] of parsed) {
      if (fileName === `${referenceLocale}.json`) continue
      compareLeafMaps(refLeaves, leaves, `${label}/${fileName}`)
    }
  }

  return refLeaves ? refLeaves.size : 0
}

async function checkExtensionManifestLocales(configuredLocales) {
  const entries = await readdir(extensionManifestLocalesDir, { withFileTypes: true })
  const dirNames = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  const dirNameSet = new Set(dirNames)
  const expectedDirs = configuredLocales.map(toChromeLocaleDir)
  const expectedDirSet = new Set(expectedDirs)

  for (const dir of expectedDirs) {
    if (!dirNameSet.has(dir))
      errors.push(`extension/public/_locales/${dir}: manifest locale directory is missing`)
  }

  for (const dir of dirNames) {
    if (!expectedDirSet.has(dir))
      errors.push(`extension/public/_locales/${dir}: unexpected manifest locale directory`)
  }

  const parsed = new Map()
  for (const dir of dirNames) {
    const filePath = `extension/public/_locales/${dir}/messages.json`
    try {
      const value = JSON.parse(
        await readFile(new URL(`${dir}/messages.json`, extensionManifestLocalesDir), 'utf8'),
      )
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${filePath}: root must be an object`)
        continue
      }
      const keySet = new Set()
      for (const [key, entry] of Object.entries(value)) {
        if (
          !entry ||
          typeof entry !== 'object' ||
          typeof entry.message !== 'string' ||
          entry.message.length === 0
        ) {
          errors.push(`${filePath}:${key}: must contain a non-empty string "message"`)
        }
        keySet.add(key)
      }
      parsed.set(dir, keySet)
    } catch (error) {
      errors.push(`${filePath}: invalid JSON (${error.message})`)
    }
  }

  const refKeys = parsed.get(referenceChromeLocale)
  if (refKeys) {
    for (const [dir, keySet] of parsed) {
      if (dir === referenceChromeLocale) continue
      for (const key of refKeys) {
        if (!keySet.has(key))
          errors.push(`extension/public/_locales/${dir}/messages.json:${key}: key is missing`)
      }
      for (const key of keySet) {
        if (!refKeys.has(key))
          errors.push(`extension/public/_locales/${dir}/messages.json:${key}: unexpected key`)
      }
    }
  }
}

async function checkRegistrySourceMatchesConfig(fileUrl, label, expectedPairs) {
  const source = await readFile(fileUrl, 'utf8')
  const matches = [
    ...source.matchAll(
      /\{\s*code:\s*['"]([^'"]+)['"],\s*name:\s*['"]([^'"]+)['"],\s*emoji:\s*['"]([^'"]+)['"]\s*\}/g,
    ),
  ]
  const actualPairs = matches.map((m) => `${m[1]}=${m[2]}=${m[3]}`)
  if (actualPairs.join('\0') !== expectedPairs.join('\0')) {
    errors.push(
      `${label}: locale registry differs from i18n/config.json; expected [${expectedPairs.join(', ')}], got [${actualPairs.join(', ')}]`,
    )
  }
}

let config

try {
  config = JSON.parse(await readFile(configPath, 'utf8'))
} catch (error) {
  errors.push(`i18n/config.json: invalid JSON (${error.message})`)
}

let configuredModules = []
let configuredLocales = []
let configuredPairs = []

if (config) {
  if (!Array.isArray(config.modules)) {
    errors.push('i18n/config.json: modules must be an array')
  } else {
    configuredModules = config.modules.filter((module, index) => {
      if (typeof module === 'string' && module.length > 0) return true
      errors.push(`i18n/config.json:modules.${index}: module must be a non-empty string`)
      return false
    })

    for (const module of findDuplicates(configuredModules))
      errors.push(`i18n/config.json:modules: duplicate module "${module}"`)
  }

  if (!Array.isArray(config.locales)) {
    errors.push('i18n/config.json: locales must be an array')
  } else {
    configuredLocales = config.locales.flatMap((locale, index) => {
      if (!locale || typeof locale !== 'object' || Array.isArray(locale)) {
        errors.push(`i18n/config.json:locales.${index}: locale must be an object`)
        return []
      }

      for (const field of ['code', 'name', 'emoji']) {
        if (typeof locale[field] !== 'string' || locale[field].length === 0)
          errors.push(`i18n/config.json:locales.${index}.${field}: must be a non-empty string`)
      }

      if (typeof locale.code === 'string' && locale.code.length > 0) {
        if (
          typeof locale.name === 'string' &&
          locale.name.length > 0 &&
          typeof locale.emoji === 'string' &&
          locale.emoji.length > 0
        ) {
          configuredPairs.push(`${locale.code}=${locale.name}=${locale.emoji}`)
        }
        return [locale.code]
      }
      return []
    })

    for (const code of findDuplicates(configuredLocales))
      errors.push(`i18n/config.json:locales: duplicate locale code "${code}"`)
  }
}

if (!configuredLocales.includes(referenceLocale))
  errors.push(`i18n/config.json:locales: reference locale "${referenceLocale}" is missing`)

// 1. Web locale packs (`i18n/locales/<locale>/*.json`)
const localeEntries = await readdir(localesDir, { withFileTypes: true })
const localeNames = localeEntries
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const localeNameSet = new Set(localeNames)
const configuredLocaleSet = new Set(configuredLocales)

for (const locale of configuredLocales) {
  if (!localeNameSet.has(locale))
    errors.push(`i18n/locales/${locale}: configured locale directory is missing`)
}

for (const locale of localeNames) {
  if (!configuredLocaleSet.has(locale))
    errors.push(`i18n/locales/${locale}: unexpected locale directory`)
}

const expectedModuleNames = configuredModules.map((module) => `${module}.json`)
const expectedModuleNameSet = new Set(expectedModuleNames)
const locales = new Map()

for (const locale of localeNames) {
  const localeDir = new URL(`${locale}/`, localesDir)
  const moduleNames = (await readdir(localeDir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort()
  const moduleNameSet = new Set(moduleNames)
  const modules = new Map()

  for (const moduleName of expectedModuleNames) {
    if (!moduleNameSet.has(moduleName))
      errors.push(`i18n/locales/${locale}/${moduleName}: configured module file is missing`)
  }

  for (const moduleName of moduleNames) {
    if (!expectedModuleNameSet.has(moduleName))
      errors.push(`i18n/locales/${locale}/${moduleName}: unexpected module file`)
  }

  for (const moduleName of moduleNames) {
    const filePath = `i18n/locales/${locale}/${moduleName}`

    try {
      const value = JSON.parse(await readFile(new URL(moduleName, localeDir), 'utf8'))
      modules.set(moduleName, getLeafValues(value, filePath))
    } catch (error) {
      errors.push(`${filePath}: invalid JSON (${error.message})`)
    }
  }

  locales.set(locale, modules)
}

const reference = locales.get(referenceLocale)
let webKeyCount = 0

if (reference) {
  for (const moduleName of expectedModuleNames) {
    webKeyCount += reference.get(moduleName)?.size ?? 0
  }

  for (const [locale, modules] of locales) {
    if (locale === referenceLocale) continue

    for (const moduleName of expectedModuleNames) {
      const referenceLeaves = reference.get(moduleName)
      const leaves = modules.get(moduleName)

      if (!referenceLeaves || !leaves) continue
      compareLeafMaps(referenceLeaves, leaves, `i18n/locales/${locale}/${moduleName}`)
    }
  }
}

// 2. Canonical registry parity (shared + Mobile App)
if (configuredPairs.length > 0) {
  await checkRegistrySourceMatchesConfig(
    sharedLocalesPath,
    'shared/config/locales.ts',
    configuredPairs,
  )
  await checkRegistrySourceMatchesConfig(
    appI18nIndexPath,
    'app/src/lib/i18n/index.ts',
    configuredPairs,
  )
}

// 3. Extension UI & browser manifest locales
const extensionKeyCount = await checkFlatJsonLocaleDir(
  extensionLocalesDir,
  'extension/src/lib/locales',
  configuredLocales,
)
await checkExtensionManifestLocales(configuredLocales)

// 4. Mobile App locales
const appKeyCount = await checkFlatJsonLocaleDir(
  appLocalesDir,
  'app/src/locales',
  configuredLocales,
)

if (errors.length > 0) {
  console.error(`Locale contract check failed with ${errors.length} error(s):`)
  for (const error of errors) console.error(`- ${error}`)
  process.exitCode = 1
} else {
  console.log(
    `Locale contracts valid: ${configuredLocales.length} locales across Web (${configuredModules.length} modules, ${webKeyCount} keys), Extension (${extensionKeyCount} keys + _locales), and App (${appKeyCount} keys).`,
  )
}
