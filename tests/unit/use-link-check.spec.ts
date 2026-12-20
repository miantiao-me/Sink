import { LinkCheckConfigSchema, LinkCheckRequestSchema } from '../../shared/schemas/link-check'

describe('link check schemas', () => {
  it('accepts valid check config values within bounds', () => {
    expect(LinkCheckConfigSchema.parse({ timeout: 6, batchSize: 6 })).toEqual({
      timeout: 6,
      batchSize: 6,
    })
    expect(LinkCheckConfigSchema.parse({ timeout: 30, batchSize: 10 })).toEqual({
      timeout: 30,
      batchSize: 10,
    })
  })

  it('rejects out-of-range timeout or batchSize values', () => {
    expect(LinkCheckConfigSchema.safeParse({ timeout: 0, batchSize: 5 }).success).toBe(false)
    expect(LinkCheckConfigSchema.safeParse({ timeout: 31, batchSize: 5 }).success).toBe(false)
    expect(LinkCheckConfigSchema.safeParse({ timeout: 6, batchSize: 0 }).success).toBe(false)
    expect(LinkCheckConfigSchema.safeParse({ timeout: 6, batchSize: 11 }).success).toBe(false)
  })

  it('validates cursor-based request payloads', () => {
    expect(LinkCheckRequestSchema.parse({ limit: 5, timeout: 6 })).toMatchObject({
      limit: 5,
      timeout: 6,
    })
    expect(LinkCheckRequestSchema.parse({ cursor: 'abc', limit: 10, timeout: 15 })).toEqual({
      cursor: 'abc',
      limit: 10,
      timeout: 15,
    })
  })
})
