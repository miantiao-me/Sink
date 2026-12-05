import type { H3Event } from 'h3'
import type { Compilable } from 'kysely'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeAccessLog } from '../../server/utils/access-log'
import { useWAE } from '../../server/utils/cloudflare'

vi.mock('#shared/utils/flag', () => ({ getFlag: vi.fn() }))

const event = {
  context: {
    cloudflare: { env: {} },
    link: { id: 'link-id' },
  },
} as unknown as H3Event

const query = {} as Compilable

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('writeAccessLog', () => {
  it('silently skips production writes without an Analytics Engine binding', () => {
    vi.stubEnv('NODE_ENV', 'production')

    expect(() => writeAccessLog(event, {})).not.toThrow()
  })
})

describe('useWAE', () => {
  it.each([
    { cfAccountId: '', cfApiToken: 'token' },
    { cfAccountId: 'account', cfApiToken: '' },
  ])('returns empty data without requesting when credentials are incomplete', async (config) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('useRuntimeConfig', () => config)
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(event, query)).resolves.toEqual({ data: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('logs sanitized upstream error details and rethrows when SQL requests fail', async () => {
    const error = Object.assign(new Error('bad request'), {
      response: {
        status: 400,
        statusText: 'Bad Request',
        _data: 'Table does not exist',
      },
    })
    const fetchMock = vi.fn().mockRejectedValue(error)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('useRuntimeConfig', () => ({
      cfAccountId: 'account',
      cfApiToken: 'secret-token',
    }))
    vi.stubGlobal('compileAnalyticsQuery', () => 'select * from sink where blob1 in (\'private-slug\')')
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(event, query)).rejects.toBe(error)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.cloudflare.com/client/v4/accounts/account/analytics_engine/sql',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer secret-token' },
        body: 'select * from sink where blob1 in (\'private-slug\')',
        retry: 1,
        retryDelay: 100,
      },
    )
    expect(consoleErrorSpy).toHaveBeenCalledWith('[analytics] SQL request failed', {
      status: 400,
      statusText: 'Bad Request',
      data: 'Table does not exist',
    })
    expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain('secret-token')
    expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain('private-slug')
  })

  it('logs the error message for non-HTTP failures and truncates long response bodies', async () => {
    const networkError = new Error('network timeout')
    const longError = Object.assign(new Error('gateway error'), {
      status: 502,
      statusText: 'Bad Gateway',
      data: 'x'.repeat(600),
    })
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(networkError)
      .mockRejectedValueOnce(longError)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('useRuntimeConfig', () => ({
      cfAccountId: 'account',
      cfApiToken: 'secret-token',
    }))
    vi.stubGlobal('compileAnalyticsQuery', () => 'select 1 from sink')
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(event, query)).rejects.toBe(networkError)
    expect(consoleErrorSpy).toHaveBeenLastCalledWith('[analytics] SQL request failed', {
      status: undefined,
      statusText: undefined,
      data: undefined,
      message: 'network timeout',
    })

    await expect(useWAE(event, query)).rejects.toBe(longError)
    expect(consoleErrorSpy).toHaveBeenLastCalledWith('[analytics] SQL request failed', {
      status: 502,
      statusText: 'Bad Gateway',
      data: `${'x'.repeat(500)}…`,
    })
  })
})
