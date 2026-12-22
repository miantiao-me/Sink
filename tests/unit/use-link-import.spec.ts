import { ImportDataSchema } from '../../shared/schemas/import'
import { useMigrationStore } from '../../src/stores/useMigrationStore'

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('ImportDataSchema', () => {
  it('accepts object payloads, arrays, and versionless wrappers while rejecting empty links', () => {
    expect(
      ImportDataSchema.safeParse({
        version: '1.0',
        links: [{ slug: 'import-0', url: 'https://example.com/0' }],
      }).success,
    ).toBe(true)

    const fromArray = ImportDataSchema.safeParse([
      { slug: 'import-1', url: 'https://example.com/1' },
    ])
    expect(fromArray).toMatchObject({
      success: true,
      data: { version: '1.0' },
    })

    const withoutVersion = ImportDataSchema.safeParse({
      links: [{ slug: 'import-2', url: 'https://example.com/2' }],
    })
    expect(withoutVersion.success).toBe(true)

    expect(ImportDataSchema.safeParse({ version: '1.0', links: [] }).success).toBe(false)
  })
})

describe('useMigrationStore', () => {
  beforeEach(() => {
    useMigrationStore.getState().reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('paginates through migration batches and finishes as completed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        makeJsonResponse({
          scanned: 2,
          inserted: 2,
          skipped: 0,
          expired: 0,
          failed: 0,
          failedItems: [],
          cursor: 'next-cursor',
          list_complete: false,
          completed: false,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          scanned: 1,
          inserted: 0,
          skipped: 1,
          expired: 0,
          failed: 0,
          failedItems: [],
          list_complete: true,
          completed: true,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          completed: true,
          marker: {
            version: 1,
            completedAt: '2026-01-01T00:00:00.000Z',
            scanned: 3,
            inserted: 2,
            skipped: 1,
            expired: 0,
          },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await useMigrationStore.getState().runMigration()

    const state = useMigrationStore.getState()
    expect(state.phase).toBe('completed')
    expect(state.totals).toEqual({ scanned: 3, inserted: 2, skipped: 1, expired: 0, failed: 0 })
    expect(state.marker?.completedAt).toBe('2026-01-01T00:00:00.000Z')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('stops and reports error when any migration item fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        makeJsonResponse({
          scanned: 1,
          inserted: 0,
          skipped: 0,
          expired: 0,
          failed: 1,
          failedItems: [{ slug: 'bad', reason: 'Invalid payload' }],
          list_complete: false,
          completed: false,
        }),
      ),
    )

    await useMigrationStore.getState().runMigration()

    const state = useMigrationStore.getState()
    expect(state.phase).toBe('error')
    expect(state.error).toBe('Invalid payload')
    expect(state.failedItems).toHaveLength(1)
  })

  it('moves the status check into the error phase when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('status unavailable')))

    await expect(useMigrationStore.getState().checkStatus()).rejects.toThrow('status unavailable')

    const state = useMigrationStore.getState()
    expect(state.phase).toBe('error')
    expect(state.error).toContain('status unavailable')
  })
})
