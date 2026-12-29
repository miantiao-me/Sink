import { env } from 'cloudflare:workers'

import { fetch, fetchWithAuth, postJson, setLinkStoreD1Mode, TEST_PNG_BYTES } from '../utils'

describe('/api/upload/image', () => {
  it('uploads and serves a PNG with immutable cache metadata', async () => {
    const formData = new FormData()
    const file = new File([TEST_PNG_BYTES], 'test.png', { type: 'image/png' })
    const slug = `upload-${crypto.randomUUID()}`
    formData.append('file', file)
    formData.append('slug', slug)

    let key: string | undefined
    try {
      const response = await fetchWithAuth('/api/upload/image', {
        method: 'POST',
        body: formData,
      })
      expect(response.status).toBe(200)

      const data = (await response.json()) as { url: string; key: string }
      key = data.key
      expect(data.url).toBe(`/_assets/${data.key}`)
      expect(data.key).toMatch(new RegExp(`^images/${slug}/[a-z0-9]+\\.png$`))

      const assetResponse = await fetch(data.url)
      expect(assetResponse.status).toBe(200)
      expect(new Uint8Array(await assetResponse.arrayBuffer())).toEqual(TEST_PNG_BYTES)
      expect(assetResponse.headers.get('Content-Type')).toBe('image/png')
      expect(assetResponse.headers.get('ETag')).toBeTruthy()
      expect(assetResponse.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    } finally {
      if (key) await env.R2!.delete(key)
    }
  })

  it('stores an ICO favicon with an .ico extension', async () => {
    const formData = new FormData()
    const slug = `upload-${crypto.randomUUID()}`
    formData.append(
      'file',
      new File([TEST_PNG_BYTES], 'favicon.ico', { type: 'image/vnd.microsoft.icon' }),
    )
    formData.append('slug', slug)
    formData.append('kind', 'favicon')

    let key: string | undefined
    try {
      const response = await fetchWithAuth('/api/upload/image', {
        method: 'POST',
        body: formData,
      })
      expect(response.status).toBe(200)

      key = ((await response.json()) as { key: string }).key
      expect(key).toMatch(new RegExp(`^images/${slug}/[a-z0-9]+\\.ico$`))
    } finally {
      if (key) await env.R2!.delete(key)
    }
  })

  it('rejects ICO files for link preview images and SVG files for favicons', async () => {
    for (const [kind, file] of [
      ['image', new File(['ico'], 'favicon.ico', { type: 'image/x-icon' })],
      ['favicon', new File(['<svg/>'], 'favicon.svg', { type: 'image/svg+xml' })],
    ] as const) {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('slug', 'test-slug')
      formData.append('kind', kind)

      const response = await fetchWithAuth('/api/upload/image', {
        method: 'POST',
        body: formData,
      })
      expect(response.status).toBe(400)
    }
  })

  it('rejects asset paths outside images', async () => {
    const response = await fetch('/_assets/documents/test.txt')
    expect(response.status).toBe(403)
  })

  it('returns 400 when file is missing', async () => {
    const formData = new FormData()
    formData.append('slug', 'test-slug')

    const response = await fetchWithAuth('/api/upload/image', {
      method: 'POST',
      body: formData,
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 when slug is missing', async () => {
    const formData = new FormData()
    const file = new File(['test'], 'test.png', { type: 'image/png' })
    formData.append('file', file)

    const response = await fetchWithAuth('/api/upload/image', {
      method: 'POST',
      body: formData,
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid file type', async () => {
    const formData = new FormData()
    const file = new File(['test content'], 'test.txt', { type: 'text/plain' })
    formData.append('file', file)
    formData.append('slug', 'test-slug')

    const response = await fetchWithAuth('/api/upload/image', {
      method: 'POST',
      body: formData,
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 for file exceeding 5MB limit', async () => {
    const formData = new FormData()
    const largeContent = new Uint8Array(5 * 1024 * 1024 + 1)
    const file = new File([largeContent], 'large.png', { type: 'image/png' })
    formData.append('file', file)
    formData.append('slug', 'test-slug')

    const response = await fetchWithAuth('/api/upload/image', {
      method: 'POST',
      body: formData,
    })
    expect(response.status).toBe(400)
  })

  it.each(['invalid<>slug/path', '../escape', '%2e%2e', '/absolute'])(
    'rejects invalid upload slug %s',
    async (slug) => {
      const formData = new FormData()
      const file = new File([TEST_PNG_BYTES], 'test.png', { type: 'image/png' })
      formData.append('file', file)
      formData.append('slug', slug)

      const response = await fetchWithAuth('/api/upload/image', {
        method: 'POST',
        body: formData,
      })
      expect(response.status).toBe(400)
    },
  )

  it('retains uploaded R2 assets by default on link delete and deletes them when requested', async () => {
    await setLinkStoreD1Mode()
    const slugA = `asset-keep-${crypto.randomUUID()}`
    const slugB = `asset-del-${crypto.randomUUID()}`
    const keyKeep = `images/${slugA}/keep.png`
    const keyDelOld = `images/${slugB}/old.png`
    const keyDelCurrent = `images/${slugB}/current.png`

    try {
      await env.R2!.put(keyKeep, TEST_PNG_BYTES)
      await env.R2!.put(keyDelOld, TEST_PNG_BYTES)
      await env.R2!.put(keyDelCurrent, TEST_PNG_BYTES)

      expect(
        (
          await postJson('/api/link/create', {
            url: 'https://example.com/a',
            slug: slugA,
            image: `/_assets/${keyKeep}`,
          })
        ).status,
      ).toBe(201)
      expect(
        (
          await postJson('/api/link/create', {
            url: 'https://example.com/b',
            slug: slugB,
            image: `/_assets/${keyDelCurrent}`,
          })
        ).status,
      ).toBe(201)

      // Default delete leaves R2 assets untouched.
      expect((await postJson('/api/link/delete', { slug: slugA })).status).toBe(204)
      expect(await env.R2!.get(keyKeep)).not.toBeNull()

      // Opt-in deleteAssets removes every object under images/<slug>/ without affecting other slugs.
      expect((await postJson('/api/link/delete', { slug: slugB, deleteAssets: true })).status).toBe(
        204,
      )
      expect(await env.R2!.get(keyDelOld)).toBeNull()
      expect(await env.R2!.get(keyDelCurrent)).toBeNull()
      expect(await env.R2!.get(keyKeep)).not.toBeNull()
    } finally {
      await env.R2!.delete([keyKeep, keyDelOld, keyDelCurrent])
    }
  })
})
