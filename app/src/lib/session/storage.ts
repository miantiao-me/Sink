import * as SecureStore from 'expo-secure-store'

import { APIError, type SavedInstance } from '../api/types'
import { extractInstanceDisplay, normalizeServerURL } from '../formatters'
import { t } from '../i18n'

// Legacy single-instance keys (migrated automatically on first launch).
const LEGACY_SERVER_URL_KEY = 'sink.auth.serverURL'
const LEGACY_SITE_TOKEN_KEY = 'sink.auth.siteToken'

const INSTANCES_META_KEY = 'sink.instances.v1'
const ACTIVE_INSTANCE_KEY = 'sink.instances.activeId'

type StoredInstanceMeta = Omit<SavedInstance, 'token' | 'cfAccessClientSecret'>

let lastPersistedMetaJson: string | null = null

function credentialKey(id: string, kind: 'tok' | 'cfsec'): string {
  return `sink.instance.${kind}.${id.replace(/[^a-zA-Z0-9._-]/g, '_')}`
}

function writeSecret(key: string, value?: string) {
  return value ? SecureStore.setItemAsync(key, value) : SecureStore.deleteItemAsync(key)
}

export async function saveCredentials(instance: SavedInstance) {
  await Promise.all([
    writeSecret(credentialKey(instance.id, 'tok'), instance.token),
    writeSecret(credentialKey(instance.id, 'cfsec'), instance.cfAccessClientSecret),
  ])
}

export async function deleteCredentials(id: string) {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(credentialKey(id, 'tok')),
    SecureStore.deleteItemAsync(credentialKey(id, 'cfsec')),
  ])
}

export async function saveActiveId(id: string | null) {
  if (id) return SecureStore.setItemAsync(ACTIVE_INSTANCE_KEY, id)
  await Promise.allSettled([
    SecureStore.deleteItemAsync(ACTIVE_INSTANCE_KEY),
    SecureStore.deleteItemAsync(LEGACY_SERVER_URL_KEY),
    SecureStore.deleteItemAsync(LEGACY_SITE_TOKEN_KEY),
  ])
}

function shortHash(value: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

function makeInstanceId(serverURL: string): string {
  const schemePrefix = serverURL.toLowerCase().startsWith('http://') ? 'h_' : ''
  const clean = serverURL
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9.-]/g, '_')
    .slice(0, 48)
  const hash = shortHash(serverURL.toLowerCase())
  return `${schemePrefix}${clean || 'inst'}_${hash}`
}

export async function persistMetaList(list: SavedInstance[]): Promise<void> {
  const meta: StoredInstanceMeta[] = list.map((inst) => ({
    id: inst.id,
    serverURL: inst.serverURL,
    serverDisplay: inst.serverDisplay,
    label: inst.label,
    cfAccessClientId: inst.cfAccessClientId,
    name: inst.name,
    verifiedUser: inst.verifiedUser,
    isAdmin: inst.isAdmin,
    disableOg: inst.disableOg,
    redirectWithQuery: inst.redirectWithQuery,
  }))
  const serialized = JSON.stringify(meta)
  if (serialized === lastPersistedMetaJson) return
  await SecureStore.setItemAsync(INSTANCES_META_KEY, serialized)
  lastPersistedMetaJson = serialized
}

export function resolveInstanceId(
  instances: SavedInstance[],
  serverURL: string,
  editingId?: string,
): string {
  if (editingId) {
    if (!instances.some((item) => item.id === editingId)) {
      throw new APIError('notFound', {
        detail: t('errors.instance_removed'),
      })
    }
    return editingId
  }
  const existing = instances.find((item) => item.serverURL === serverURL)
  if (existing) return existing.id

  // An edited instance can still own the ID derived from its original URL.
  const base = makeInstanceId(serverURL)
  let id = base
  for (let n = 1; instances.some((item) => item.id === id); n++) {
    id = `${base}_${n}`
  }
  return id
}

export async function loadInstances() {
  const [rawMeta, savedActiveId] = await Promise.all([
    SecureStore.getItemAsync(INSTANCES_META_KEY),
    SecureStore.getItemAsync(ACTIVE_INSTANCE_KEY),
  ])

  lastPersistedMetaJson = rawMeta
  let hydrated: SavedInstance[] = []

  if (rawMeta) {
    const parsed = JSON.parse(rawMeta) as StoredInstanceMeta[]
    if (Array.isArray(parsed)) {
      const loaded = await Promise.all(
        parsed.map(async (item): Promise<SavedInstance | null> => {
          const [token, cfSecret] = await Promise.all([
            SecureStore.getItemAsync(credentialKey(item.id, 'tok')),
            item.cfAccessClientId
              ? SecureStore.getItemAsync(credentialKey(item.id, 'cfsec'))
              : null,
          ])
          const normalized = normalizeServerURL(item.serverURL)
          if (!normalized || (!token && !cfSecret)) return null
          return {
            ...item,
            serverURL: normalized,
            serverDisplay: extractInstanceDisplay(normalized),
            token: token ?? '',
            cfAccessClientSecret: cfSecret ?? undefined,
          }
        }),
      )
      hydrated = loaded.filter((item) => item !== null)
    }
  } else {
    // Seamless one-time migration from v2.0.0 single-instance keys.
    const [legacyServer, legacyToken] = await Promise.all([
      SecureStore.getItemAsync(LEGACY_SERVER_URL_KEY),
      SecureStore.getItemAsync(LEGACY_SITE_TOKEN_KEY),
    ])
    const normalized = legacyServer ? normalizeServerURL(legacyServer) : null
    if (normalized && legacyToken) {
      const id = makeInstanceId(normalized)
      const migrated: SavedInstance = {
        id,
        serverURL: normalized,
        serverDisplay: extractInstanceDisplay(normalized),
        token: legacyToken,
      }
      hydrated = [migrated]
      await Promise.all([persistMetaList(hydrated), saveCredentials(migrated), saveActiveId(id)])
    }
  }

  return { hydrated, savedActiveId }
}
