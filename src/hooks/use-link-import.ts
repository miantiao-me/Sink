import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { ImportData, ImportResult, ImportResultItem } from '#shared/schemas/import'
import { ImportDataSchema } from '#shared/schemas/import'
import { createExportFilename } from '#shared/utils/export-file'
import { apiFetch } from '@/lib/api'
import { saveAsJson } from '@/lib/file'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

type ImportStatus = 'selecting' | 'ready' | 'importing' | 'complete'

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
  const kvBatchLimit = useRuntimeConfigStore((state) => state.config.kvBatchLimit)
  const batchSize = options.batchSize ?? Math.max(1, Math.floor(kvBatchLimit / 2))

  const [status, setStatus] = useState<ImportStatus>('selecting')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [parsedData, setParsedData] = useState<ImportData | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [importProgress, setImportProgress] = useState(0)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const statusRef = useRef<ImportStatus>('selecting')

  const updateStatus = (next: ImportStatus) => {
    statusRef.current = next
    setStatus(next)
  }

  const handleFile = useCallback(
    async (file: File) => {
      setSelectedFile(file)
      setParsedData(null)
      setParseError(null)
      setValidationErrors([])
      setImportResult(null)
      setImportProgress(0)
      updateStatus('selecting')

      if (!file.name.endsWith('.json')) {
        setParseError(t('migrate.import.errors.invalid_json'))
        return
      }

      let data: unknown
      try {
        data = JSON.parse(await file.text())
      } catch {
        setParseError(t('migrate.import.errors.parse_error'))
        return
      }

      const parsed = ImportDataSchema.safeParse(data)
      if (!parsed.success) {
        const errors = parsed.error.issues.slice(0, 10).map((issue) => {
          const path = issue.path.join('.')
          return `${path}: ${issue.message}`
        })
        if (parsed.error.issues.length > 10) errors.push(`… (+${parsed.error.issues.length - 10})`)

        setValidationErrors(errors)
        setParseError(t('migrate.import.errors.invalid_format'))
        return
      }

      setParsedData(parsed.data)
      updateStatus('ready')
    },
    [t],
  )

  const importLinks = useCallback(async () => {
    if (!parsedData || statusRef.current !== 'ready') return

    updateStatus('importing')
    setImportProgress(0)
    setImportResult(null)

    const requestImport =
      options.requestImport ??
      ((data) => apiFetch<ImportResult>('/api/link/import', { method: 'POST', body: data }))
    const delay = options.delay ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

    const allLinks = parsedData.links
    const totalBatches = Math.ceil(allLinks.length / batchSize)
    const result = emptyResult()

    for (let index = 0; index < totalBatches; index++) {
      const batchStart = index * batchSize
      const batch = allLinks.slice(batchStart, Math.min((index + 1) * batchSize, allLinks.length))

      try {
        const batchResult = await requestImport({
          version: parsedData.version,
          links: batch,
        })
        mergeBatchResult(result, batchResult, batchStart)
      } catch (error) {
        for (const [itemIndex, link] of batch.entries()) {
          result.failed++
          result.failedItems.push({
            index: batchStart + itemIndex,
            slug: link.slug,
            url: link.url,
            reason:
              error instanceof Error ? error.message : t('migrate.import.errors.batch_failed'),
          })
        }
      }

      setImportProgress(Math.round(((index + 1) / totalBatches) * 100))
      if (index < totalBatches - 1) await delay(1000)
    }

    setImportResult(result)
    updateStatus('complete')
    if (result.success > 0)
      toast.success(t('migrate.import.result.success_message', { count: result.success }))
  }, [parsedData, batchSize, options.requestImport, options.delay, t])

  const downloadItems = useCallback(
    (
      items: ImportResultItem[] | undefined,
      filename: string,
      transform?: (item: ImportResultItem, originalLink: unknown) => unknown,
    ) => {
      if (!items?.length) return

      const links = items.map((item) => {
        const originalLink = parsedData?.links[item.index]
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
    [parsedData],
  )

  const downloadSuccessItems = useCallback(() => {
    downloadItems(importResult?.successItems, 'success')
  }, [downloadItems, importResult])

  const downloadSkippedItems = useCallback(() => {
    downloadItems(importResult?.skippedItems, 'skipped')
  }, [downloadItems, importResult])

  const downloadFailedItems = useCallback(() => {
    downloadItems(importResult?.failedItems, 'failed', (item, originalLink) => ({
      ...(originalLink as object),
      _importError: (item as ImportResultItem & { reason: string }).reason,
    }))
  }, [downloadItems, importResult])

  const reset = useCallback(() => {
    if (statusRef.current === 'importing') return
    updateStatus('selecting')
    setSelectedFile(null)
    setParsedData(null)
    setParseError(null)
    setValidationErrors([])
    setImportResult(null)
    setImportProgress(0)
  }, [])

  return {
    selectedFile,
    parsedData,
    parseError,
    validationErrors,
    isImporting: status === 'importing',
    importProgress,
    importResult,
    handleFile,
    importLinks,
    downloadSuccessItems,
    downloadSkippedItems,
    downloadFailedItems,
    reset,
  }
}
