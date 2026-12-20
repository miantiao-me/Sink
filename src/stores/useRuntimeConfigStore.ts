import { create } from 'zustand'

import { DEFAULT_PUBLIC_RUNTIME_CONFIG, type PublicRuntimeConfig } from '#shared/config/app'
import { apiFetch } from '@/lib/api'

interface RuntimeConfigState {
  config: PublicRuntimeConfig
  loaded: boolean
  loading: boolean
  loadConfig: () => Promise<PublicRuntimeConfig>
  setConfig: (config: Partial<PublicRuntimeConfig>) => void
}

let inflight: Promise<PublicRuntimeConfig> | null = null

export const useRuntimeConfigStore = create<RuntimeConfigState>((set, get) => ({
  config: { ...DEFAULT_PUBLIC_RUNTIME_CONFIG },
  loaded: false,
  loading: false,

  setConfig(partial) {
    set((state) => ({
      config: { ...state.config, ...partial },
      loaded: true,
    }))
  },

  async loadConfig() {
    if (get().loaded) return get().config
    if (inflight) return inflight

    set({ loading: true })
    inflight = apiFetch<PublicRuntimeConfig>('/api/config', { skipAuthRedirect: true })
      .then((data) => {
        const merged: PublicRuntimeConfig = {
          ...DEFAULT_PUBLIC_RUNTIME_CONFIG,
          ...data,
        }
        set({ config: merged, loaded: true, loading: false })
        return merged
      })
      .catch(() => {
        set({ loading: false })
        return get().config
      })
      .finally(() => {
        inflight = null
      })

    return inflight
  },
}))
