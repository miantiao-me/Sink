import { describe, expect, it } from 'vitest'

import {
  createEmptyPages,
  failPageRefresh,
  startPageRefresh,
  type FilterPageState,
} from '@/lib/links/store-reducers'

const offline = { kind: 'requestFailed', message: 'Connection lost' } as const

describe('link list refresh', () => {
  it('exposes a retryable error when the first page fails', () => {
    const loading = startPageRefresh(createEmptyPages().active)
    const failed = failPageRefresh(loading, offline)

    expect(failed).toMatchObject({ status: 'error', links: [], error: 'Connection lost' })
    expect(startPageRefresh(failed)).toEqual(loading)
  })

  it('keeps cached rows and pagination available when refreshing fails', () => {
    const page: FilterPageState = {
      status: 'ready',
      links: [{ id: '1', slug: 'sink', url: 'https://example.com' }],
      cursor: 'next-page',
      listComplete: false,
      error: null,
    }

    const refreshing = startPageRefresh(page)
    expect(refreshing.status).toBe('refreshing')
    expect(failPageRefresh(refreshing, offline)).toEqual({ ...page, error: 'Connection lost' })
  })
})
