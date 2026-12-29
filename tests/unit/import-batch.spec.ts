import { resolveImportBatchSize } from '../../src/lib/import-batch'

describe('import batch sizing', () => {
  it.each([
    [50, 100, 25],
    [25, 100, 12],
    [1, 100, 1],
    [0, 100, 1],
    [Number.NaN, 100, 1],
    [Number.MAX_VALUE, 100, 50],
    [50, 8, 8],
    [50, 0, 1],
  ])('uses %i with request limit %i to send %i links', (limit, requestLimit, expected) => {
    expect(resolveImportBatchSize(limit, requestLimit)).toBe(expected)
  })

  it('bounds an explicit size by both request and client limits', () => {
    expect(resolveImportBatchSize(50, 10, 30)).toBe(10)
    expect(resolveImportBatchSize(50, 500, 500)).toBe(100)
    expect(resolveImportBatchSize(50, 10, Infinity)).toBe(1)
  })
})
