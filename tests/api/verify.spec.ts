import type { VerifyResponse } from '../../shared/types/auth'
import { fetch, fetchWithAuth } from '../utils'

describe('/api/verify', () => {
  it.each([
    ['/api/link/list', 'GET'],
    ['/api/link/create', 'POST'],
    ['/api/link/edit', 'PUT'],
    ['/api/link/delete', 'POST'],
    ['/api/link/import', 'POST'],
    ['/api/link/export', 'GET'],
    ['/api/link/ai', 'GET'],
    ['/api/link/og-ai', 'GET'],
    ['/api/stats/counters', 'GET'],
    ['/api/logs/events', 'GET'],
    ['/api/upload/image', 'POST'],
    ['/api/backup', 'POST'],
  ])('guards %s before processing its request', async (path, method) => {
    expect((await fetch(path, { method })).status).toBe(401)
    expect(
      (await fetch(path, { method, headers: { Authorization: 'Basic invalid' } })).status,
    ).toBe(401)
  })

  it('returns the expected verification data with valid auth', async () => {
    const response = await fetchWithAuth('/api/verify')
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('application/json')

    const data = (await response.json()) as VerifyResponse
    expect(data).toMatchObject({
      name: 'Sink',
      url: 'https://sink.cool',
      authMethod: 'site-token',
      userID: 'root',
      userEmail: 'root@localhost',
      accessEnabled: false,
      isAdmin: true,
      disableOg: false,
      redirectWithQuery: false,
    })
  })

  it('returns 401 when accessing without auth', async () => {
    const response = await fetch('/api/verify')
    expect(response.status).toBe(401)
  })

  it('returns 401 with invalid token', async () => {
    const response = await fetch('/api/verify', {
      headers: { Authorization: 'Bearer invalid-token-12345' },
    })
    expect(response.status).toBe(401)
  })

  it('does not trust an Access header when Access is not configured', async () => {
    const response = await fetch('/api/verify', {
      headers: { 'Cf-Access-Jwt-Assertion': 'unsigned-token' },
    })
    expect(response.status).toBe(401)
  })

  it('does not trust an Access cookie when Access is not configured', async () => {
    const response = await fetch('/api/verify', {
      headers: { Cookie: 'CF_Authorization=unsigned-token' },
    })
    expect(response.status).toBe(401)
  })
})
