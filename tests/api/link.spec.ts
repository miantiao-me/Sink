import { env } from 'cloudflare:workers'

import { links } from '../../server/database/schema'
import {
  db,
  deleteStoredLinks,
  expectMaskedPassword,
  expectStoredHashedPassword,
  fetch,
  fetchWithAuth,
  getStoredLink,
  getD1Link,
  postJson,
  putJson,
  setLinkStoreD1Mode,
} from '../utils'

const createdSlugs = new Set<string>()

beforeEach(async () => {
  env.NUXT_PUBLIC_LINK_PROXY_ENABLED = 'false'
  await setLinkStoreD1Mode()
})

function trackSlug(slug: string) {
  createdSlugs.add(slug)
  return slug
}

function createLinkPayload() {
  return {
    url: 'https://example.com',
    slug: trackSlug(`test-${crypto.randomUUID()}`),
  }
}

afterEach(async () => {
  await deleteStoredLinks([...createdSlugs])
  createdSlugs.clear()
})

describe('/api/link/ai', () => {
  it('returns a fallback slug when Workers AI fails', async () => {
    const runSpy = vi.spyOn(env.AI, 'run').mockRejectedValue(new Error('Workers AI unavailable'))
    const toMarkdownSpy = vi
      .spyOn(env.AI, 'toMarkdown')
      .mockRejectedValue(new Error('Markdown conversion unavailable'))

    try {
      const response = await fetchWithAuth(
        `/api/link/ai?url=${encodeURIComponent('https://example.com/fallback-slug')}`,
      )
      expect(response.status).toBe(200)

      const data = (await response.json()) as { slug: string }
      expect(data.slug).toBe('fallback-slug')
      expect(data.slug).not.toBe('')
      expect(runSpy).toHaveBeenCalledOnce()
    } finally {
      runSpy.mockRestore()
      toMarkdownSpy.mockRestore()
    }
  })

  it('returns 400 when url parameter is missing', async () => {
    const response = await fetchWithAuth('/api/link/ai')
    expect(response.status).toBe(400)
  })

  it('returns 400 when url parameter is invalid', async () => {
    const response = await fetchWithAuth('/api/link/ai?url=not-a-valid-url')
    expect(response.status).toBe(400)
  })
})

describe('/api/link/og-ai', () => {
  it('returns fallback metadata when Workers AI fails', async () => {
    const runSpy = vi.spyOn(env.AI, 'run').mockRejectedValue(new Error('Workers AI unavailable'))
    const toMarkdownSpy = vi
      .spyOn(env.AI, 'toMarkdown')
      .mockRejectedValue(new Error('Markdown conversion unavailable'))

    try {
      const response = await fetchWithAuth(
        `/api/link/og-ai?url=${encodeURIComponent('https://example.com/fallback-metadata')}`,
      )
      expect(response.status).toBe(200)

      const data = (await response.json()) as { title: string; description: string }
      expect(data.title).toBe('example.com')
      expect(data.description).not.toBe('')
      expect(runSpy).toHaveBeenCalledOnce()
    } finally {
      runSpy.mockRestore()
      toMarkdownSpy.mockRestore()
    }
  })

  it('returns 400 when url parameter is missing', async () => {
    const response = await fetchWithAuth('/api/link/og-ai')
    expect(response.status).toBe(400)
  })

  it('returns 400 when url parameter is invalid', async () => {
    const response = await fetchWithAuth('/api/link/og-ai?url=not-a-valid-url')
    expect(response.status).toBe(400)
  })
})

describe('/api/link/create', { concurrent: false }, () => {
  it('generates identity, slug, and timestamps by default', async () => {
    const before = Math.floor(Date.now() / 1000)
    const response = await postJson('/api/link/create', { url: 'https://example.com/generated' })
    expect(response.status).toBe(201)

    const data = (await response.json()) as {
      link: { id: string; slug: string; createdAt: number; updatedAt: number; tags: string[] }
    }
    trackSlug(data.link.slug)
    expect(data.link.id).toHaveLength(10)
    expect(data.link.slug).not.toBe('')
    expect(data.link.createdAt).toBeGreaterThanOrEqual(before)
    expect(data.link.updatedAt).toBeGreaterThanOrEqual(before)
    expect(data.link.tags).toEqual([])
  })

  it('generates a slug when an empty one is sent', async () => {
    const response = await postJson('/api/link/create', {
      url: 'https://example.com/blank-slug',
      slug: '',
    })
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { slug: string }; shortLink: string }
    trackSlug(data.link.slug)
    expect(data.link.slug).not.toBe('')
    expect(data.shortLink).toContain(data.link.slug)
  })

  it('rejects non-http(s) and protocol-relative favicons', async () => {
    for (const favicon of [
      'javascript:alert(1)',
      'data:image/png;base64,AA==',
      '//evil.example/icon.png',
    ]) {
      const response = await postJson('/api/link/create', {
        url: 'https://example.com/favicon-check',
        slug: `bad-favicon-${crypto.randomUUID()}`,
        favicon,
      })
      expect(response.status, favicon).toBe(400)
    }
  })

  it('creates new link with valid data', async () => {
    const payload = createLinkPayload()
    const response = await postJson('/api/link/create', payload)
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: typeof payload; shortLink: string }
    expect(data.link).toBeDefined()
    expect(data.link.url).toBe(payload.url)
    expect(data.link.slug).toBe(payload.slug)
    expect(data.shortLink).toContain(payload.slug)
  })

  it('creates and searches for a long target URL', async () => {
    const slug = trackSlug(`long-url-${crypto.randomUUID()}`)
    const url = `https://example.com/preview?payload=${'a'.repeat(9_000)}`
    const response = await postJson('/api/link/create', { url, slug })

    expect(response.status).toBe(201)
    const data = (await response.json()) as { link: { url: string } }
    expect(data.link.url).toBe(url)

    const searchResponse = await postJson('/api/link/search', { url, limit: 20 })
    expect(searchResponse.status).toBe(200)
    expect(await searchResponse.json()).toEqual([
      expect.objectContaining({
        slug,
        url: 'https://example.com/preview',
      }),
    ])
  })

  it('returns 400 when URL exceeds the configured maximum length', async () => {
    const url = `https://example.com/?payload=${'a'.repeat(16_384)}`
    const response = await postJson('/api/link/create', {
      url,
      slug: `overlong-url-${crypto.randomUUID()}`,
    })

    expect(response.status).toBe(400)
    const data = (await response.json()) as { data: { message: string } }
    expect(data.data.message).toContain('URL must not exceed 16384 characters')
  })

  it('rejects oversized geo maps before validating every key and keeps the 400 response bounded', async () => {
    const geo = Object.fromEntries(
      Array.from({ length: 2_000 }, (_, index) => [`invalid-key-${index}`, 'not-a-url']),
    )
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug: `oversized-geo-${crypto.randomUUID()}`,
      geo,
    })

    expect(response.status).toBe(400)
    const text = await response.text()
    expect(text.length).toBeLessThan(2_048)

    const body = JSON.parse(text) as {
      message: string
      data: { message: string; issues: unknown[] }
    }
    expect(body.data.message).toContain('676')
    expect(body.data.issues).toHaveLength(1)
  })

  it('bounds validation error responses when a request triggers many zod issues', async () => {
    // Stays under the 676-key geo limit so z.record validates every entry and emits hundreds of issues.
    const geo = Object.fromEntries(
      Array.from({ length: 500 }, (_, index) => [`bad-${index}`, 'not-a-url']),
    )
    const response = await postJson('/api/link/create', {
      url: 'not-a-url',
      slug: `many-issues-${crypto.randomUUID()}`,
      geo,
    })

    expect(response.status).toBe(400)
    const text = await response.text()
    expect(text.length).toBeLessThan(2_048)

    const body = JSON.parse(text) as { data: { message: string; issues: unknown[] } }
    expect(body.data.issues).toHaveLength(5)
    expect(body.data.message).toContain('more)')
  })

  it('returns 409 when slug already exists', async () => {
    const payload = createLinkPayload()
    await postJson('/api/link/create', payload)

    const duplicateResponse = await postJson('/api/link/create', payload)
    expect(duplicateResponse.status).toBe(409)
  })

  it('masks password in response and stores hashed password', async () => {
    const password = 'secret123'
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`create-password-${crypto.randomUUID()}`),
      password,
    }

    const response = await postJson('/api/link/create', payload)
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { password?: string } }
    expectMaskedPassword(data.link.password, password)
    await expectStoredHashedPassword(payload.slug, password)
  })

  it('hides plaintext tail for short passwords (< 6 chars)', async () => {
    const password = '989'
    const payload = {
      url: 'https://example.com/short-password',
      slug: trackSlug(`create-short-password-${crypto.randomUUID()}`),
      password,
    }

    const response = await postJson('/api/link/create', payload)
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { password?: string } }
    expectMaskedPassword(data.link.password, password)
    await expectStoredHashedPassword(payload.slug, password)

    const queryResponse = await fetchWithAuth(`/api/link/query?slug=${payload.slug}`)
    expect(queryResponse.status).toBe(200)
    const queried = (await queryResponse.json()) as { password?: string }
    expectMaskedPassword(queried.password, password)
  })

  it('returns 400 when url is missing', async () => {
    const response = await postJson('/api/link/create', { slug: 'test-slug' })
    expect(response.status).toBe(400)
  })

  it('returns 400 when url is invalid', async () => {
    const response = await postJson('/api/link/create', {
      url: 'not-a-valid-url',
      slug: 'test-slug',
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 when slug is reserved', async () => {
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug: 'dashboard',
    })
    expect(response.status).toBe(400)
    expect(await getStoredLink('dashboard')).toBeNull()
  })

  it('returns 400 when slug only differs from a reserved slug by case', async () => {
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug: 'Dashboard',
    })
    expect(response.status).toBe(400)
    expect(await getStoredLink('dashboard')).toBeNull()
  })

  it('creates a link whose slug only contains a reserved slug', async () => {
    const slug = trackSlug(`dashboard-${crypto.randomUUID()}`)
    const response = await postJson('/api/link/create', { url: 'https://example.com', slug })
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { slug: string } }
    expect(data.link.slug).toBe(slug)
  })

  it('accepts lowercase geo key and returns uppercase key', async () => {
    const slug = trackSlug(`geo-lower-${crypto.randomUUID()}`)
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug,
      geo: { cn: 'https://cn.example.com' },
    })
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { geo?: Record<string, string> } }
    expect(data.link.geo).toEqual({ CN: 'https://cn.example.com' })
  })

  it('returns 400 when geo key is invalid', async () => {
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug: `geo-key-invalid-${crypto.randomUUID()}`,
      geo: { USA: 'https://usa.example.com' },
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 when geo url is invalid', async () => {
    const response = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug: `geo-url-invalid-${crypto.randomUUID()}`,
      geo: { CN: 'not-a-valid-url' },
    })
    expect(response.status).toBe(400)
  })

  it('returns 401 when accessing without auth', async () => {
    const response = await postJson('/api/link/create', {}, false)
    expect(response.status).toBe(401)
  })
})

describe('/api/link/upsert', { concurrent: false }, () => {
  it('creates new link with valid data', async () => {
    const payload = createLinkPayload()
    const response = await postJson('/api/link/upsert', payload)
    expect(response.status).toBe(201)
  })

  it('handles an existing link with valid data', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await postJson('/api/link/upsert', {
      ...payload,
      url: 'https://updated.example.com',
    })
    expect(response.status).toBe(200)
  })

  it('returns 400 when slug is reserved', async () => {
    const response = await postJson('/api/link/upsert', {
      url: 'https://example.com',
      slug: 'dashboard',
    })
    expect(response.status).toBe(400)
    expect(await getStoredLink('dashboard')).toBeNull()
  })

  it('masks password in response and stores hashed password', async () => {
    const password = 'upsert-secret123'
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`upsert-password-${crypto.randomUUID()}`),
      password,
    }

    const response = await postJson('/api/link/upsert', payload)
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { password?: string } }
    expectMaskedPassword(data.link.password, password)
    await expectStoredHashedPassword(payload.slug, password)
  })
})

describe('/api/link/query', { concurrent: false }, () => {
  it('returns link data for valid slug', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await fetchWithAuth(`/api/link/query?slug=${payload.slug}`)
    expect(response.status).toBe(200)

    const data = (await response.json()) as { url: string; slug: string }
    expect(data).toMatchObject(payload)
  })

  it('returns masked password without exposing plaintext or hash', async () => {
    const password = 'query-secret123'
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`query-password-${crypto.randomUUID()}`),
      password,
    }

    const createResponse = await postJson('/api/link/create', payload)
    expect(createResponse.status).toBe(201)

    const response = await fetchWithAuth(`/api/link/query?slug=${payload.slug}`)
    expect(response.status).toBe(200)

    const data = (await response.json()) as { password?: string }
    expectMaskedPassword(data.password, password)
  })

  it('returns 404 when slug does not exist', async () => {
    const response = await fetchWithAuth('/api/link/query?slug=non-existent-slug-12345')
    expect(response.status).toBe(404)
  })

  it('returns 400 when slug parameter is missing', async () => {
    const response = await fetchWithAuth('/api/link/query')
    expect(response.status).toBe(400)
  })

  it('returns 401 when accessing without auth', async () => {
    const response = await fetch('/api/link/query?slug=auth-guard')
    expect(response.status).toBe(401)
  })
})

describe('/api/link/list', { concurrent: false }, () => {
  it('returns the requested deterministic link', async () => {
    const payload = { ...createLinkPayload(), tags: [`tag-${crypto.randomUUID().slice(0, 8)}`] }
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await fetchWithAuth(
      `/api/link/list?limit=1&sort=az&status=all&tag=${payload.tags[0]}`,
    )
    expect(response.status).toBe(200)

    const data = (await response.json()) as {
      links: { slug: string; url: string }[]
      list_complete: boolean
    }
    expect(data.links).toHaveLength(1)
    expect(data.links[0]).toMatchObject({ slug: payload.slug, url: payload.url })
    expect(data.list_complete).toBe(true)
  })

  it('returns masked passwords without exposing plaintext or hashes', async () => {
    const password = 'list-secret123'
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`list-password-${crypto.randomUUID()}`),
      password,
    }

    const createResponse = await postJson('/api/link/create', payload)
    expect(createResponse.status).toBe(201)

    const response = await fetchWithAuth('/api/link/list?limit=999')
    expect(response.status).toBe(200)

    const data = (await response.json()) as { links: { slug: string; password?: string }[] }
    const link = data.links.find((link) => link.slug === payload.slug)
    expectMaskedPassword(link?.password, password)
  })

  it('accepts the maximum limit', async () => {
    const response = await fetchWithAuth('/api/link/list?limit=1000')
    expect(response.status).toBe(200)
  })

  it('returns 400 when limit exceeds maximum', async () => {
    const response = await fetchWithAuth('/api/link/list?limit=1001')
    expect(response.status).toBe(400)
  })
})

describe('/api/link/search', { concurrent: false }, () => {
  it('returns only the matching link', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await fetchWithAuth(`/api/link/search?q=${payload.slug}&status=all`)
    expect(response.status).toBe(200)

    const data = (await response.json()) as { slug: string; url: string }[]
    expect(data).toHaveLength(1)
    expect(data[0]).toMatchObject(payload)
  })
})

describe('/api/link/edit', { concurrent: false }, () => {
  it('updates existing link with valid data', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await putJson('/api/link/edit', {
      ...payload,
      url: 'https://edited.example.com',
    })
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: unknown; shortLink: string }
    expect(data).toHaveProperty('link')
    expect(data).toHaveProperty('shortLink')
  })

  it('preserves, changes, and clears password with edit semantics', async () => {
    const initialPassword = 'secret123'
    const newPassword = 'changed456'
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`edit-password-${crypto.randomUUID()}`),
      password: initialPassword,
    }

    const createResponse = await postJson('/api/link/create', payload)
    expect(createResponse.status).toBe(201)

    const createdData = (await createResponse.json()) as { link: { password?: string } }
    expectMaskedPassword(createdData.link.password, initialPassword)
    const storedAfterCreate = await getStoredLink(payload.slug)
    await expectStoredHashedPassword(payload.slug, initialPassword)

    const preservePasswordResponse = await putJson('/api/link/edit', {
      url: payload.url,
      slug: payload.slug,
    })
    expect(preservePasswordResponse.status).toBe(201)
    const preserveData = (await preservePasswordResponse.json()) as { link: { password?: string } }
    expectMaskedPassword(preserveData.link.password, initialPassword)
    const storedAfterPreserve = await getStoredLink(payload.slug)
    expect(storedAfterPreserve?.password).toBe(storedAfterCreate?.password)

    const changePasswordResponse = await putJson('/api/link/edit', {
      url: payload.url,
      slug: payload.slug,
      password: newPassword,
    })
    expect(changePasswordResponse.status).toBe(201)
    const changeData = (await changePasswordResponse.json()) as { link: { password?: string } }
    expectMaskedPassword(changeData.link.password, newPassword)
    const storedAfterChange = await getStoredLink(payload.slug)
    await expectStoredHashedPassword(payload.slug, newPassword)
    expect(storedAfterChange?.password).not.toBe(storedAfterCreate?.password)

    const clearPasswordResponse = await putJson('/api/link/edit', {
      url: payload.url,
      slug: payload.slug,
      password: '',
    })
    expect(clearPasswordResponse.status).toBe(201)
    const clearData = (await clearPasswordResponse.json()) as { link: { password?: string } }
    expect(clearData.link.password).toBeUndefined()
    const storedAfterClear = await getStoredLink(payload.slug)
    expect(storedAfterClear?.password).toBeUndefined()
  })

  it('removes optional fields when not provided in edit', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    // Proxy is a stored field; the instance flag only governs request-time
    // delivery, so writing it does not require the flag.
    const setResponse = await putJson('/api/link/edit', {
      ...payload,
      comment: 'test comment',
      title: 'test title',
      cloaking: true,
      redirectWithQuery: true,
      proxy: true,
    })
    expect(setResponse.status).toBe(201)
    const setData = (await setResponse.json()) as {
      link: {
        comment?: string
        title?: string
        cloaking?: boolean
        redirectWithQuery?: boolean
        proxy?: boolean
      }
    }
    expect(setData.link.comment).toBe('test comment')
    expect(setData.link.title).toBe('test title')
    expect(setData.link.cloaking).toBe(true)
    expect(setData.link.redirectWithQuery).toBe(true)
    expect(setData.link.proxy).toBe(true)

    const removeResponse = await putJson('/api/link/edit', payload)
    expect(removeResponse.status).toBe(201)
    const removeData = (await removeResponse.json()) as {
      link: {
        comment?: string
        title?: string
        cloaking?: boolean
        redirectWithQuery?: boolean
        proxy?: boolean
      }
    }
    expect(removeData.link.comment).toBeUndefined()
    expect(removeData.link.title).toBeUndefined()
    expect(removeData.link.cloaking).toBeUndefined()
    expect(removeData.link.redirectWithQuery).toBeUndefined()
    expect(removeData.link.proxy).toBeUndefined()
  })

  it('removes geo when not provided in edit', async () => {
    const payload = {
      url: 'https://example.com',
      slug: trackSlug(`edit-clear-geo-${crypto.randomUUID()}`),
      geo: { CN: 'https://cn.example.com' },
    }

    const createResponse = await postJson('/api/link/create', payload)
    expect(createResponse.status).toBe(201)

    const editResponse = await putJson('/api/link/edit', { url: payload.url, slug: payload.slug })
    expect(editResponse.status).toBe(201)

    const data = (await editResponse.json()) as { link: { geo?: Record<string, string> } }
    expect(data.link.geo).toBeUndefined()
  })

  it('returns 404 when editing non-existent link', async () => {
    const payload = { url: 'https://example.com', slug: 'non-existent-slug-for-edit-12345' }
    const response = await putJson('/api/link/edit', payload)
    expect(response.status).toBe(404)
  })

  it('returns 400 when body is invalid', async () => {
    const response = await putJson('/api/link/edit', { url: 'invalid-url' })
    expect(response.status).toBe(400)
  })

  it('returns 400 when slug is missing', async () => {
    const response = await putJson('/api/link/edit', { url: 'https://example.com' })
    expect(response.status).toBe(400)
  })
})

describe('/api/link/edit unsafe', { concurrent: false }, () => {
  it('creates, queries, edits, and deletes a link with unsafe semantics', async () => {
    const unsafePayload = {
      url: 'https://example.com',
      slug: trackSlug(`unsafe-test-${crypto.randomUUID()}`),
    }
    const response = await postJson('/api/link/create', { ...unsafePayload, unsafe: true })
    expect(response.status).toBe(201)

    const data = (await response.json()) as { link: { unsafe?: boolean } }
    expect(data.link.unsafe).toBe(true)
    const queryResponse = await fetchWithAuth(`/api/link/query?slug=${unsafePayload.slug}`)
    expect(queryResponse.status).toBe(200)

    const queryData = (await queryResponse.json()) as { unsafe?: boolean }
    expect(queryData.unsafe).toBe(true)

    const removeResponse = await putJson('/api/link/edit', unsafePayload)
    expect(removeResponse.status).toBe(201)

    const removeData = (await removeResponse.json()) as { link: { unsafe?: boolean } }
    expect(removeData.link.unsafe).toBeUndefined()

    const setResponse = await putJson('/api/link/edit', { ...unsafePayload, unsafe: true })
    expect(setResponse.status).toBe(201)

    const setData = (await setResponse.json()) as { link: { unsafe?: boolean } }
    expect(setData.link.unsafe).toBe(true)

    const deleteResponse = await postJson('/api/link/delete', { slug: unsafePayload.slug })
    expect(deleteResponse.status).toBe(204)
  })
})

describe('/api/link/delete', { concurrent: false }, () => {
  it('deletes link with valid slug and auth', async () => {
    const payload = createLinkPayload()
    expect((await postJson('/api/link/create', payload)).status).toBe(201)

    const response = await postJson('/api/link/delete', { slug: payload.slug })
    expect(response.status).toBe(204)
  })

  it('returns 400 when slug is missing', async () => {
    const response = await postJson('/api/link/delete', {})
    expect(response.status).toBe(400)
  })

  it('returns 400 when slug is empty', async () => {
    const response = await postJson('/api/link/delete', { slug: '' })
    expect(response.status).toBe(400)
  })
})

describe('link proxy field persistence', { concurrent: false }, () => {
  // The instance flag only governs request-time delivery; writes always store
  // the `proxy` field.
  it('lets edits keep or clear a stored proxy flag while the flag is off', async () => {
    const slug = trackSlug(`legacy-proxy-${crypto.randomUUID()}`)
    const id = `legacy-${crypto.randomUUID().slice(0, 8)}`
    const now = Math.floor(Date.now() / 1000)
    await db.insert(links).values({
      slug,
      id,
      url: 'https://example.com/legacy',
      createdAt: now,
      updatedAt: now,
      proxy: true,
      normalizedUrl: 'https://example.com/legacy',
    })
    await env.KV.put(
      `link:${slug}`,
      JSON.stringify({
        slug,
        id,
        url: 'https://example.com/legacy',
        createdAt: now,
        updatedAt: now,
        proxy: true,
        tags: [],
      }),
    )

    const keepResponse = await putJson('/api/link/edit', {
      url: 'https://example.com/legacy',
      slug,
      proxy: true,
      comment: 'kept proxy flag',
    })
    expect(keepResponse.status).toBe(201)
    const keepData = (await keepResponse.json()) as { link: { proxy?: boolean; comment?: string } }
    expect(keepData.link.proxy).toBe(true)
    expect(keepData.link.comment).toBe('kept proxy flag')

    const clearResponse = await putJson('/api/link/edit', {
      url: 'https://example.com/legacy',
      slug,
      proxy: false,
    })
    expect(clearResponse.status).toBe(201)
    const clearData = (await clearResponse.json()) as { link: { proxy?: boolean } }
    expect(clearData.link.proxy).toBe(false)
  })
})

describe('multi-domain link persistence and filtering', { concurrent: false }, () => {
  it('normalizes domain on create/edit, uses it in shortLink, and supports list/count/search filtering', async () => {
    const domainA = `a-${crypto.randomUUID().slice(0, 8)}.example.com`
    const domainB = `b-${crypto.randomUUID().slice(0, 8)}.example.com`
    const slugA = trackSlug(`domain-a-${crypto.randomUUID().slice(0, 8)}`)
    const slugB = trackSlug(`domain-b-${crypto.randomUUID().slice(0, 8)}`)
    const slugAny = trackSlug(`domain-any-${crypto.randomUUID().slice(0, 8)}`)
    const keyword = `multidomain-${crypto.randomUUID().slice(0, 8)}`

    const invalid = await postJson('/api/link/create', {
      url: 'https://example.com/invalid-domain',
      slug: trackSlug(`domain-bad-${crypto.randomUUID().slice(0, 8)}`),
      domain: 'bad.example.com/with-path',
    })
    expect(invalid.status).toBe(400)

    const createA = await postJson('/api/link/create', {
      url: 'https://example.com/a',
      slug: slugA,
      domain: `https://${domainA.toUpperCase()}/`,
      comment: keyword,
    })
    expect(createA.status).toBe(201)
    const dataA = (await createA.json()) as { link: { domain?: string }; shortLink: string }
    expect(dataA.link.domain).toBe(domainA)
    expect(dataA.shortLink).toBe(`http://${domainA}/${slugA}`)

    expect(
      (
        await postJson('/api/link/create', {
          url: 'https://example.com/b',
          slug: slugB,
          domain: domainB,
          comment: keyword,
        })
      ).status,
    ).toBe(201)

    expect(
      (
        await postJson('/api/link/create', {
          url: 'https://example.com/any',
          slug: slugAny,
          comment: keyword,
        })
      ).status,
    ).toBe(201)

    const listA = await fetchWithAuth(
      `/api/link/list?domain=${encodeURIComponent(domainA.toUpperCase())}`,
    )
    expect(listA.status).toBe(200)
    const listData = (await listA.json()) as { links: { slug: string; domain?: string }[] }
    expect(listData.links.map((l) => l.slug)).toEqual([slugA])

    const countA = await fetchWithAuth(`/api/link/count?domain=${encodeURIComponent(domainA)}`)
    expect(countA.status).toBe(200)
    expect(await countA.json()).toEqual({ count: 1 })

    const searchA = await fetchWithAuth(
      `/api/link/search?q=${encodeURIComponent(keyword)}&domain=${encodeURIComponent(domainA)}`,
    )
    expect(searchA.status).toBe(200)
    const searchData = (await searchA.json()) as { slug: string; domain?: string }[]
    expect(searchData.map((item) => ({ slug: item.slug, domain: item.domain }))).toEqual([
      { slug: slugA, domain: domainA },
    ])

    // Editing without domain clears domain back to all-domains.
    const clearEdit = await putJson('/api/link/edit', {
      url: 'https://example.com/a',
      slug: slugA,
      comment: keyword,
    })
    expect(clearEdit.status).toBe(201)
    const clearedData = (await clearEdit.json()) as { link: { domain?: string }; shortLink: string }
    expect(clearedData.link.domain).toBeUndefined()
    expect(clearedData.shortLink).toBe(`http://localhost/${slugA}`)

    const countAfterClear = await fetchWithAuth(
      `/api/link/count?domain=${encodeURIComponent(domainA)}`,
    )
    expect(await countAfterClear.json()).toEqual({ count: 0 })
  })
})

it('blocks configured slugs on writes and skips only reserved import entries', async () => {
  env.SINK_RESERVED_SLUGS = ' Admin , admin, Login '
  try {
    const config = await (await fetch('/api/config')).json()
    expect(config).toMatchObject({ reservedSlugs: ['dashboard', 'admin', 'login'] })
    const blocked = { slug: 'AdMiN', url: 'https://example.com' }
    for (const path of ['create', 'upsert'])
      expect((await postJson('/api/link/' + path, blocked)).status).toBe(400)
    const allowed = createLinkPayload()
    const imported = await postJson('/api/link/import', { links: [blocked, allowed] })
    expect(await imported.json()).toMatchObject({
      success: 1,
      skipped: 1,
      skippedItems: [{ index: 0, reason: 'Reserved slug' }],
    })
  } finally {
    delete env.SINK_RESERVED_SLUGS
  }
})

it('caps demo links at five minutes and rejects import, edit and deletion', async () => {
  env.SINK_PREVIEW_MODE = 'true'
  try {
    const link = createLinkPayload()
    const now = Math.floor(Date.now() / 1000)
    expect((await postJson('/api/link/create', { ...link, expiration: now + 86400 })).status).toBe(
      201,
    )
    const stored = await getD1Link(link.slug)
    expect(stored?.effectiveExpiresAt).toBeGreaterThanOrEqual(now + 300)
    expect(stored?.effectiveExpiresAt).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 300)
    expect((await postJson('/api/link/import', { links: [link] })).status).toBe(403)
    expect((await putJson('/api/link/edit', link)).status).toBe(403)
    expect((await postJson('/api/link/delete', { slug: link.slug })).status).toBe(403)
  } finally {
    delete env.SINK_PREVIEW_MODE
  }
})
