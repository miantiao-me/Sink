import { nanoid } from 'nanoid'
import { storage } from 'wxt/utils/storage'

import type { PublicRuntimeConfig } from '#shared/config/app'
import { type ChartPaletteId, DEFAULT_CHART_PALETTE_ID } from '#shared/config/chart-palettes'
import { type LocaleCode, matchSupportedLocale } from '#shared/config/locales'

export type ThemePreference = 'system' | 'light' | 'dark'
export type LocalePreference = 'auto' | LocaleCode

export interface InstanceProfile {
  id: string
  origin: string
  siteToken: string
  cfAccessClientId?: string
  cfAccessClientSecret?: string
  defaultDomain?: string
  disableOg?: boolean
  redirectWithQuery?: boolean
  cachedConfig?: PublicRuntimeConfig
  lastVerifiedAt?: number
}

export interface ExtensionPreferences {
  theme: ThemePreference
  locale: LocalePreference
  quickShortenMenu: boolean
  autoCopyOnCreate: boolean
  chartPalette: ChartPaletteId
}

export const DEFAULT_PREFERENCES: ExtensionPreferences = {
  theme: 'system',
  locale: 'auto',
  quickShortenMenu: false,
  autoCopyOnCreate: true,
  chartPalette: DEFAULT_CHART_PALETTE_ID,
}

// Keep tokens strictly in `local:` storage so secrets never sync across browsers in plaintext.
const instancesStorage = storage.defineItem<InstanceProfile[]>('local:sink.instances', {
  fallback: [],
})

const activeInstanceIdStorage = storage.defineItem<string | null>('local:sink.activeInstanceId', {
  fallback: null,
})

export const preferencesStorage = storage.defineItem<ExtensionPreferences>(
  'local:sink.preferences',
  {
    fallback: DEFAULT_PREFERENCES,
  },
)

function normalizePreferences(raw?: Partial<ExtensionPreferences> | null): ExtensionPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...raw,
    locale: matchSupportedLocale(raw?.locale) ?? 'auto',
  }
}

export async function getActiveInstance(): Promise<InstanceProfile | null> {
  const [instances, activeId] = await storage.getItems([instancesStorage, activeInstanceIdStorage])
  return selectActiveInstance(
    instances!.value as InstanceProfile[],
    activeId!.value as string | null,
  )
}

export function selectActiveInstance(
  instances: InstanceProfile[],
  activeId: string | null,
): InstanceProfile | null {
  return instances.find((item) => item.id === activeId) ?? instances[0] ?? null
}

export async function readExtensionStorage(): Promise<{
  instances: InstanceProfile[]
  activeId: string | null
  preferences: ExtensionPreferences
}> {
  const [instances, activeId, preferences] = await storage.getItems([
    instancesStorage,
    activeInstanceIdStorage,
    preferencesStorage,
  ])
  return {
    instances: instances!.value as InstanceProfile[],
    activeId: activeId!.value as string | null,
    preferences: normalizePreferences(preferences!.value as ExtensionPreferences),
  }
}

export function watchExtensionStorage(handlers: {
  onInstances: (instances: InstanceProfile[]) => void
  onActiveId: (id: string | null) => void
  onPreferences: (preferences: ExtensionPreferences) => void
}): () => void {
  // Preference edits must preserve instance references held by the UI.
  const unwatchInstances = instancesStorage.watch((next) => handlers.onInstances(next ?? []))
  const unwatchActive = activeInstanceIdStorage.watch((next) => handlers.onActiveId(next ?? null))
  const unwatchPrefs = preferencesStorage.watch((next) =>
    handlers.onPreferences(normalizePreferences(next)),
  )

  return () => {
    unwatchInstances()
    unwatchActive()
    unwatchPrefs()
  }
}

export async function setActiveInstanceId(id: string | null): Promise<void> {
  await activeInstanceIdStorage.setValue(id)
}

export async function upsertInstanceProfile(
  input: Omit<InstanceProfile, 'id'> & { id?: string },
): Promise<InstanceProfile> {
  const current = await instancesStorage.getValue()
  const existing = input.id ? current.find((item) => item.id === input.id) : undefined
  const profile: InstanceProfile = {
    ...existing,
    ...input,
    id: existing?.id ?? input.id ?? nanoid(10),
  }

  const next = existing
    ? current.map((item) => (item.id === profile.id ? profile : item))
    : [...current, profile]

  await instancesStorage.setValue(next)
  const activeId = await activeInstanceIdStorage.getValue()
  if (!activeId || !next.some((item) => item.id === activeId)) {
    await activeInstanceIdStorage.setValue(profile.id)
  }
  return profile
}

export async function deleteInstanceProfile(id: string): Promise<{
  removedOrigin?: string
  remainingUseOrigin: boolean
}> {
  const current = await instancesStorage.getValue()
  const removed = current.find((item) => item.id === id)
  const next = current.filter((item) => item.id !== id)
  await instancesStorage.setValue(next)

  const activeId = await activeInstanceIdStorage.getValue()
  if (activeId === id) {
    await activeInstanceIdStorage.setValue(next[0]?.id ?? null)
  }

  return {
    removedOrigin: removed?.origin,
    remainingUseOrigin: removed ? next.some((item) => item.origin === removed.origin) : false,
  }
}

export async function updatePreferences(
  patch: Partial<ExtensionPreferences>,
): Promise<ExtensionPreferences> {
  const current = await preferencesStorage.getValue()
  const next: ExtensionPreferences = { ...current, ...patch }
  await preferencesStorage.setValue(next)
  return next
}
