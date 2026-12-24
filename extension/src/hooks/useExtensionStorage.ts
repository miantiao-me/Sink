import { useEffect, useMemo, useState } from 'react'

import {
  DEFAULT_PREFERENCES,
  type ExtensionPreferences,
  type InstanceProfile,
  readExtensionStorage,
  selectActiveInstance,
  watchExtensionStorage,
} from '~/lib/storage'

interface ExtensionStorageSnapshot {
  ready: boolean
  instances: InstanceProfile[]
  activeInstance: InstanceProfile | null
  preferences: ExtensionPreferences
}

export function useExtensionStorage(): ExtensionStorageSnapshot {
  const [ready, setReady] = useState(false)
  const [instances, setInstances] = useState<InstanceProfile[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES)

  useEffect(() => {
    let active = true

    void readExtensionStorage().then((stored) => {
      if (!active) return
      setInstances(stored.instances)
      setActiveId(stored.activeId)
      setPreferences(stored.preferences)
      setReady(true)
    })

    const unwatch = watchExtensionStorage({
      onInstances(next) {
        if (active) setInstances(next)
      },
      onActiveId(next) {
        if (active) setActiveId(next)
      },
      onPreferences(next) {
        if (active) setPreferences(next)
      },
    })

    return () => {
      active = false
      unwatch()
    }
  }, [])

  const activeInstance = useMemo(
    () => selectActiveInstance(instances, activeId),
    [instances, activeId],
  )

  return { ready, instances, activeInstance, preferences }
}
