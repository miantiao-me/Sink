import { z } from 'zod'

export const LinkCheckRequestSchema = z
  .object({
    cursor: z
      .string()
      .trim()
      .max(1024)
      .optional()
      .describe('Pagination cursor from a previous response.'),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(10)
      .default(6)
      .describe('Maximum number of links to check per page.'),
    timeout: z.coerce
      .number()
      .int()
      .min(1)
      .max(30)
      .default(6)
      .describe('Timeout in seconds for each link check.'),
  })
  .strict()

export const LinkCheckConfigSchema = z.object({
  timeout: z.coerce.number().int().min(1).max(30).default(6),
  batchSize: z.coerce.number().int().min(1).max(10).default(6),
})

export type LinkCheckRequest = z.infer<typeof LinkCheckRequestSchema>
export type LinkCheckConfig = z.infer<typeof LinkCheckConfigSchema>
export type LinkCheckConfigInput = z.input<typeof LinkCheckConfigSchema>
