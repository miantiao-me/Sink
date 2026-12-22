import { z } from 'zod'

import { resolveConfiguredListQueryLimit } from '../config/app'
import { UtmValueSchema } from './analytics'

const listQueryLimit = resolveConfiguredListQueryLimit()

/** The access-log filters every analytics query shares. */
export const FilterQuerySchema = z.object({
  id: z.string().optional(),
  startAt: z.coerce.number().int().safe().optional().describe('Start of the window, unix seconds.'),
  endAt: z.coerce.number().int().safe().optional().describe('End of the window, unix seconds.'),
  url: z.string().optional(),
  slug: z.string().optional(),
  domain: z.string().optional(),
  referer: z.string().optional(),
  utm_source: UtmValueSchema.optional().describe(
    'Exact incoming UTM source; an empty string selects untagged visits.',
  ),
  utm_campaign: UtmValueSchema.optional().describe(
    'Exact incoming UTM campaign. An empty string selects untagged visits.',
  ),
  country: z.string().optional(),
  region: z.string().optional(),
  city: z.string().optional(),
  timezone: z.string().optional(),
  language: z.string().optional(),
  os: z.string().optional(),
  browser: z.string().optional(),
  browserType: z.string().optional(),
  device: z.string().optional(),
  deviceType: z.string().optional(),
})

/** The filters plus a row limit for queries that actually paginate. */
export const QuerySchema = FilterQuerySchema.extend({
  limit: z.coerce.number().int().safe().min(1).max(listQueryLimit).default(listQueryLimit),
})

export type FilterQuery = z.infer<typeof FilterQuerySchema>
export type Query = z.infer<typeof QuerySchema>
