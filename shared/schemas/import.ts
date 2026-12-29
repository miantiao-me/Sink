import { z } from 'zod'

import { ImportLinkSchema } from './link'

const ImportObjectSchema = z.object({
  version: z.string().default('1.0'),
  exportedAt: z.string().optional(),
  count: z.number().int().optional(),
  links: z.array(ImportLinkSchema).min(1),
})

const ImportArraySchema = z.array(ImportLinkSchema).min(1)

export const ImportDataSchema = z
  .union([ImportObjectSchema, ImportArraySchema])
  .transform((data) => (Array.isArray(data) ? { version: '1.0', links: data } : data))

export type ImportData = z.infer<typeof ImportDataSchema>
export type ImportLink = z.infer<typeof ImportLinkSchema>

export interface ImportResultItem {
  index: number
  slug: string
  url: string
}

export interface ImportResult {
  success: number
  skipped: number
  failed: number
  successItems: ImportResultItem[]
  skippedItems: (ImportResultItem & { reason?: string })[]
  failedItems: (ImportResultItem & { reason: string })[]
}
