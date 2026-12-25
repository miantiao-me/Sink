import { create } from 'zustand'

import type {
  LinkMigrationMarker,
  LinkMigrationRunResult,
  LinkMigrationStatus,
} from '#shared/schemas/link-migration'
import { toErrorMessage } from '#shared/utils/error'
import { apiFetch } from '@/lib/api'

export type MigrationPhase = 'idle' | 'checking' | 'running' | 'completed' | 'error'
export type MigrationRunTrigger = 'auto' | 'manual'

export interface MigrationTotals {
  scanned: number
  inserted: number
  skipped: number
  expired: number
  failed: number
}

const EMPTY_TOTALS: MigrationTotals = {
  scanned: 0,
  inserted: 0,
  skipped: 0,
  expired: 0,
  failed: 0,
}

interface MigrationState {
  phase: MigrationPhase
  marker: LinkMigrationMarker | null
  totals: MigrationTotals
  failedItems: LinkMigrationRunResult['failedItems']
  error: string | null
  lastRunTrigger: MigrationRunTrigger | null
  checkStatus: () => Promise<LinkMigrationStatus>
  runMigration: (options?: { force?: boolean; trigger?: MigrationRunTrigger }) => Promise<void>
  autoMigrate: () => Promise<void>
  reset: () => void
}

let inFlightStatusCheck: Promise<LinkMigrationStatus> | null = null

export const useMigrationStore = create<MigrationState>((set, get) => ({
  phase: 'idle',
  marker: null,
  totals: { ...EMPTY_TOTALS },
  failedItems: [],
  error: null,
  lastRunTrigger: null,

  async checkStatus() {
    if (inFlightStatusCheck) return inFlightStatusCheck
    if (get().phase === 'idle') set({ phase: 'checking', error: null })
    const promise = (async () => {
      try {
        const status = await apiFetch<LinkMigrationStatus>('/api/link/migration/status')
        set({
          marker: status.marker,
          phase: status.completed ? 'completed' : 'idle',
          error: null,
        })
        return status
      } catch (error) {
        set({ phase: 'error', error: toErrorMessage(error) })
        throw error
      } finally {
        inFlightStatusCheck = null
      }
    })()
    inFlightStatusCheck = promise
    return promise
  },

  async runMigration(options = {}) {
    if (get().phase === 'running') return

    set({
      phase: 'running',
      error: null,
      totals: { ...EMPTY_TOTALS },
      failedItems: [],
      lastRunTrigger: options.trigger ?? 'auto',
    })

    let cursor: string | undefined
    const force = Boolean(options.force)

    try {
      for (;;) {
        const result = await apiFetch<LinkMigrationRunResult>('/api/link/migration/run', {
          method: 'POST',
          body: { cursor, force },
        })

        set((state) => ({
          totals: {
            scanned: state.totals.scanned + result.scanned,
            inserted: state.totals.inserted + result.inserted,
            skipped: state.totals.skipped + result.skipped,
            expired: state.totals.expired + result.expired,
            failed: state.totals.failed + result.failed,
          },
          failedItems: [...state.failedItems, ...result.failedItems],
        }))

        if (result.failed > 0) {
          set({
            phase: 'error',
            error: result.failedItems[0]?.reason || 'Migration failed on one or more links',
          })
          return
        }

        if (result.completed || result.list_complete || !result.cursor) {
          const status = await apiFetch<LinkMigrationStatus>('/api/link/migration/status')
          set({
            phase: 'completed',
            marker: status.marker,
            error: null,
          })
          return
        }

        cursor = result.cursor
      }
    } catch (err: unknown) {
      set({ phase: 'error', error: toErrorMessage(err) })
    }
  },

  async autoMigrate() {
    const current = get().phase
    if (current === 'completed' || current === 'running' || current === 'checking') return
    try {
      const status = await get().checkStatus()
      if (!status.completed) await get().runMigration({ trigger: 'auto' })
    } catch (err: unknown) {
      set({ phase: 'error', error: toErrorMessage(err) })
    }
  },

  reset() {
    inFlightStatusCheck = null
    set({
      phase: 'idle',
      marker: null,
      totals: { ...EMPTY_TOTALS },
      failedItems: [],
      error: null,
      lastRunTrigger: null,
    })
  },
}))
