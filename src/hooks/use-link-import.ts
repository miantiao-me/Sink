import { chunk } from 'es-toolkit/array'
import { delay as sleep } from 'es-toolkit/promise'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ImportData, ImportResult, ImportResultItem } from '#shared/schemas/import'
import { ImportDataSchema } from '#shared/schemas/import'
import { toast } from '#shared/utils/browser-toast'
import { toErrorMessage } from '#shared/utils/error'
import { createExportFilename } from '#shared/utils/export-file'
import { apiFetch } from '@/lib/api'
import { saveAsJson } from '@/lib/file'
import { resolveImportBatchSize } from '@/lib/import-batch'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

export type ImportMachineState =
  | { phase: 'idle' }
  | { phase: 'parse-error'; file: File; error: string; validationErrors: string[] }
  | { phase: 'ready'; file: File; data: ImportData }
  | { phase: 'importing'; file: File; data: ImportData; progress: number }
  | { phase: 'complete'; file: File; data: ImportData; result: ImportResult }

export interface UseLinkImportOptions {
  batchSize?: number
  requestImport?: (data: ImportData) => Promise<ImportResult>
  delay?: (ms: number) => Promise<void>
}

function emptyResult(): ImportResult {
  return {
    success: 0,
    skipped: 0,
    failed: 0,
    successItems: [],
    skippedItems: [],
    failedItems: [],
  }
}

function offsetItems<T extends ImportResultItem>(items: T[], offset: number): T[] {
  return items.map((item) => ({ ...item, index: item.index + offset }))
}

function mergeBatchResult(result: ImportResult, batchResult: ImportResult, batchStart: number) {
  result.success += batchResult.success
  result.skipped += batchResult.skipped
  result.failed += batchResult.failed
  result.successItems.push(...offsetItems(batchResult.successItems, batchStart))
  result.skippedItems.push(...offsetItems(batchResult.skippedItems, batchStart))
  result.failedItems.push(...offsetItems(batchResult.failedItems, batchStart))
}

export function useLinkImport(options: UseLinkImportOptions = {}) {
  const { t } = useTranslation()
  const config = useRuntimeConfigStore((state) => state.config)
  const batchSize = resolveImportBatchSize(
    config.kvBatchLimit,
    config.importRequestLimit,
    options.batchSize,
  )

  const [state, setState] = useState<ImportMachineState>({ phase: 'idle' })
  const stateRef = useRef<ImportMachineState>(state)

  const commit = useCallback((next: ImportMachineState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      if (stateRef.current.phase === 'importing') return

      if (!file.name.endsWith('.json')) {
        commit({
          phase: 'parse-error',
          file,
          error: t('migrate.import.errors.invalid_json'),
          validationErrors: [],
        })
        return
      }

      let data: unknown
      try {
        data = JSON.parse(await file.text())
      } catch {
        commit({
          phase: 'parse-error',
          file,
          error: t('migrate.import.errors.parse_error'),
          validationErrors: [],
        })
        return
      }

      const parsed = ImportDataSchema.safeParse(data)
      if (!parsed.success) {
        const validationErrors = parsed.error.issues.slice(0, 10).map((issue) => {
          const path = issue.path.join('.')
          return `${path}: ${issue.message}`
        })
        if (parsed.error.issues.length > 10)
          validationErrors.push(`… (+${parsed.error.issues.length - 10})`)

        commit({
          phase: 'parse-error',
          file,
          error: t('migrate.import.errors.invalid_format'),
          validationErrors,
        })
        return
      }

      commit({ phase: 'ready', file, data: parsed.data })
    },
    [commit, t],
  )

  const importLinks = useCallback(async () => {
    const current = stateRef.current
    if (current.phase !== 'ready') return

    const { file, data } = current
    commit({ phase: 'importing', file, data, progress: 0 })

    const requestImport =
      options.requestImport ??
      ((payload) => apiFetch<ImportResult>('/api/link/import', { method: 'POST', body: payload }))
    const wait = options.delay ?? sleep

    const batches = chunk(data.links, batchSize)
    const result = emptyResult()

    for (const [index, batch] of batches.entries()) {
      const batchStart = index * batchSize

      try {
        const batchResult = await requestImport({
          version: data.version,
          links: batch,
        })
        mergeBatchResult(result, batchResult, batchStart)
      } catch (error) {
        const reason = toErrorMessage(error) || t('migrate.import.errors.batch_failed')
        for (const [itemIndex, link] of batch.entries()) {
          result.failed++
          result.failedItems.push({
            index: batchStart + itemIndex,
            slug: link.slug,
            url: link.url,
            reason,
          })
        }
      }

      commit({
        phase: 'importing',
        file,
        data,
        progress: Math.round(((index + 1) / batches.length) * 100),
      })
      if (index < batches.length - 1) await wait(1000)
    }

    commit({ phase: 'complete', file, data, result })
    if (result.success > 0)
      toast.success(t('migrate.import.result.success_message', { count: result.success }))
  }, [batchSize, commit, options.delay, options.requestImport, t])

  const downloadItems = useCallback(
    (
      items: ImportResultItem[],
      filename: string,
      transform?: (item: ImportResultItem, originalLink: unknown) => unknown,
    ) => {
      const current = stateRef.current
      if (current.phase !== 'complete' || !items.length) return

      const links = items.map((item) => {
        const originalLink = current.data.links[item.index]
        return transform ? transform(item, originalLink) : { ...(originalLink as object) }
      })

      saveAsJson(
        {
          version: '1.0',
          exportedAt: new Date().toISOString(),
          count: links.length,
          links,
        },
        createExportFilename(`sink-import-${filename}`, 'json'),
      )
    },
    [],
  )

  const downloadSuccessItems = useCallback(() => {
    if (state.phase === 'complete') downloadItems(state.result.successItems, 'success')
  }, [downloadItems, state])

  const downloadSkippedItems = useCallback(() => {
    if (state.phase === 'complete') downloadItems(state.result.skippedItems, 'skipped')
  }, [downloadItems, state])

  const downloadFailedItems = useCallback(() => {
    if (state.phase !== 'complete') return
    downloadItems(state.result.failedItems, 'failed', (item, originalLink) => ({
      ...(originalLink as object),
      _importError: (item as ImportResultItem & { reason: string }).reason,
    }))
  }, [downloadItems, state])

  const reset = useCallback(() => {
    if (stateRef.current.phase === 'importing') return
    commit({ phase: 'idle' })
  }, [commit])

  return {
    state,
    handleFile,
    importLinks,
    downloadSuccessItems,
    downloadSkippedItems,
    downloadFailedItems,
    reset,
  }
}
