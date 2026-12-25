import { FetchError } from 'ofetch'

import { runApiRequest } from '../../shared/utils/api-requests'
import { getQueryClient } from '../../src/lib/query-client'

it('limits parallel analytics and skips cancelled requests still in the queue', async () => {
  const gate = Promise.withResolvers<void>()
  const send = vi.fn(() => gate.promise)
  const controller = new AbortController()
  const origin = 'https://stats.test'
  const requests = Array.from({ length: 4 }, () =>
    runApiRequest(origin, '/api/stats/views', undefined, send),
  )
  const cancelled = runApiRequest(origin, '/api/logs/events', controller.signal, send)
  await Promise.resolve()
  expect(send).toHaveBeenCalledTimes(3)
  controller.abort()
  gate.resolve()
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
  await Promise.all(requests)
  expect(send).toHaveBeenCalledTimes(4)
})

it('does not retry a throttled query or dispatch another request before Retry-After', async () => {
  const origin = 'https://limited.test'
  const error = new FetchError('Too many requests')
  const now = Date.now()
  error.response = new Response(null, {
    status: 429,
    headers: { 'Retry-After': new Date(now + 60_000).toUTCString() },
  })
  const send = vi.fn().mockRejectedValueOnce(error).mockResolvedValue('ok')
  const queryFn = () => runApiRequest(origin, '/api/stats/views', undefined, send)
  const client = getQueryClient()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  try {
    await expect(client.fetchQuery({ queryKey: ['limited'], queryFn, retryDelay: 0 })).rejects.toBe(
      error,
    )
    clock.mockReturnValue(now + 31_000)
    await expect(queryFn()).rejects.toMatchObject({ status: 429 })
    expect(send).toHaveBeenCalledTimes(1)
    clock.mockReturnValue(now + 61_000)
    await expect(queryFn()).resolves.toBe('ok')
  } finally {
    clock.mockRestore()
    client.clear()
  }
})
