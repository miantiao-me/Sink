import { isError } from 'nitro/h3'
import { z } from 'zod'

import { parseValidated } from '../../server/utils/validation'
import { toFieldErrors } from '../../src/lib/validation'

interface ValidationErrorData {
  message: string
  issues: { path: string; message: string }[]
}

function captureValidationError(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (isError(error))
      return error as { status?: number; statusCode?: number; data?: ValidationErrorData }
    throw error
  }
  throw new Error('Expected parseValidated to throw')
}

describe('parseValidated', () => {
  it('truncates long paths and messages and caps reported issues', () => {
    const longKey = 'k'.repeat(200)
    const schema = z.object({
      [longKey]: z.string().min(1, 'm'.repeat(400)),
      a: z.number(),
      b: z.number(),
      c: z.number(),
      d: z.number(),
      e: z.number(),
    })

    const caught = captureValidationError(() => parseValidated(schema, { [longKey]: '' }))

    expect(caught.status ?? caught.statusCode).toBe(400)
    expect(caught.data?.issues).toHaveLength(5)
    expect(caught.data?.issues[0]?.path.length).toBeLessThanOrEqual(128)
    expect(caught.data?.issues[0]?.message.length).toBeLessThanOrEqual(256)
    expect(caught.data?.message).toContain('(and 1 more)')
  })

  it('drops nested union errors from the 400 payload', () => {
    const item = z.object({ url: z.string().url(), slug: z.string().min(1) })
    const schema = z.union([z.array(item), z.object({ links: z.array(item) })])

    const caught = captureValidationError(() =>
      parseValidated(
        schema,
        Array.from({ length: 100 }, () => ({ url: 'bad' })),
      ),
    )

    expect(caught.status ?? caught.statusCode).toBe(400)
    expect(JSON.stringify(caught.data).length).toBeLessThan(512)
    expect(caught.data?.issues).toEqual([
      expect.objectContaining({ path: '', message: expect.any(String) }),
    ])
  })
})

describe('toFieldErrors', () => {
  it('normalizes string and structured form errors', () => {
    expect(toFieldErrors(['Required', { message: 'Invalid URL' }, { code: 'custom' }])).toEqual([
      { message: 'Required' },
      { message: 'Invalid URL' },
    ])
  })
})
