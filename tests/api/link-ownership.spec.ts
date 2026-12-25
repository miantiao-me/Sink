import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'

import { links } from '../../server/database/schema'
import { UNASSIGNED_OWNER } from '../../shared/types/link'
import {
  fetchAsUser,
  postJsonAsUser,
  putJsonAsUser,
  restoreAccessFetchInterceptor,
  TEST_ACCESS_AUDIENCE,
  TEST_ACCESS_ISSUER,
  TEST_ADMIN_EMAIL,
} from '../ownership-utils'
import {
  db,
  deleteStoredLinks,
  fetch,
  fetchWithAuth,
  getD1Link,
  postJson,
  setLinkStoreD1Mode,
  TEST_PNG_BYTES,
} from '../utils'

const ALICE = 'alice@example.com'
const BOB = 'bob@example.com'

const createdSlugs = new Set<string>()
let prevTeamDomain: string | undefined
let prevAud: string | undefined
let prevAdminEmails: string | undefined

function trackSlug(slug: string) {
  createdSlugs.add(slug)
  return slug
}

beforeAll(() => {
  prevTeamDomain = env.NUXT_CF_ACCESS_TEAM_DOMAIN
  prevAud = env.NUXT_CF_ACCESS_AUD
  prevAdminEmails = env.NUXT_ADMIN_EMAILS
  env.NUXT_CF_ACCESS_TEAM_DOMAIN = TEST_ACCESS_ISSUER
  env.NUXT_CF_ACCESS_AUD = TEST_ACCESS_AUDIENCE
  env.NUXT_ADMIN_EMAILS = TEST_ADMIN_EMAIL
})

beforeEach(async () => {
  await setLinkStoreD1Mode()
})

afterEach(async () => {
  await deleteStoredLinks([...createdSlugs])
  createdSlugs.clear()
})

afterAll(() => {
  env.NUXT_CF_ACCESS_TEAM_DOMAIN = prevTeamDomain ?? ''
  env.NUXT_CF_ACCESS_AUD = prevAud ?? ''
  env.NUXT_ADMIN_EMAILS = prevAdminEmails ?? ''
  restoreAccessFetchInterceptor()
})

async function createLinkAsUser(email: string, overrides: Record<string, unknown> = {}) {
  const slug = trackSlug(`owner-${crypto.randomUUID()}`)
  const response = await postJsonAsUser('/api/link/create', email, {
    url: 'https://example.com',
    slug,
    ...overrides,
  })
  expect(response.status).toBe(201)
  const data = (await response.json()) as { link: { id: string; slug: string } }
  return data.link
}

async function insertUnassignedLink() {
  const slug = trackSlug(`unassigned-${crypto.randomUUID()}`)
  const now = Math.floor(Date.now() / 1000)
  const id = `un${Math.random().toString(36).slice(2, 10)}`
  await db.insert(links).values({
    slug,
    id,
    url: 'https://example.com/unassigned',
    normalizedUrl: 'https://example.com/unassigned',
    createdAt: now,
    updatedAt: now,
  })
  return { slug, id }
}

describe('link ownership: session and admin-only endpoints', { concurrent: false }, () => {
  it('requires a valid Access identity when the site token is empty', async () => {
    const token = env.NUXT_SITE_TOKEN
    env.NUXT_SITE_TOKEN = ''
    try {
      expect((await fetch('/api/verify')).status).toBe(401)
      const response = await fetchAsUser('/api/verify', ALICE)
      expect(await response.json()).toMatchObject({ userEmail: ALICE, isAdmin: false })
    } finally {
      env.NUXT_SITE_TOKEN = token
    }
  })

  it('reports isAdmin accurately in /api/verify', async () => {
    const aliceVerify = await fetchAsUser('/api/verify', ALICE)
    expect(aliceVerify.status).toBe(200)
    expect(await aliceVerify.json()).toMatchObject({
      userEmail: ALICE,
      isAdmin: false,
      accessEnabled: true,
    })

    const adminVerify = await fetchAsUser('/api/verify', TEST_ADMIN_EMAIL)
    expect(adminVerify.status).toBe(200)
    expect(await adminVerify.json()).toMatchObject({
      userEmail: TEST_ADMIN_EMAIL,
      isAdmin: true,
      accessEnabled: true,
    })
  })

  it('rejects proxy configuration by a regular user', async () => {
    const link = {
      url: 'https://example.com',
      slug: trackSlug(`proxy-${crypto.randomUUID()}`),
      proxy: true,
    }
    expect((await postJsonAsUser('/api/link/create', ALICE, link)).status).toBe(403)
    for (const name of ['create_link', 'upsert_link']) {
      const response = await fetchAsUser('/api/mcp', ALICE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Mcp-Protocol-Version': '2025-11-25',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: link },
        }),
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toContain(
        '403 Only administrators can configure reverse proxy links',
      )
    }
    const imported = await postJsonAsUser('/api/link/import', ALICE, [link])
    expect(await imported.json()).toMatchObject({ success: 0, failed: 1 })
    const existing = await createLinkAsUser(ALICE)
    expect(
      (await putJsonAsUser('/api/link/edit', ALICE, { ...existing, url: link.url, proxy: true }))
        .status,
    ).toBe(403)
  })

  it('rejects non-admin calls to admin-only endpoints with 403', async () => {
    expect((await postJsonAsUser('/api/backup', ALICE, {})).status).toBe(403)
    expect((await postJsonAsUser('/api/link/migration/run', ALICE, {})).status).toBe(403)
    expect((await fetchAsUser('/api/link/owners', ALICE)).status).toBe(403)
  })
})

describe('link ownership: list, filter, tags, and search', { concurrent: false }, () => {
  it('isolates list, count, search, and tags per non-admin user while letting admins filter by owner', async () => {
    const tagAlice = `tag-a-${crypto.randomUUID().slice(0, 6)}`
    const tagBob = `tag-b-${crypto.randomUUID().slice(0, 6)}`
    const keyword = `iso-${crypto.randomUUID().slice(0, 8)}`
    const aliceLink = await createLinkAsUser(ALICE, { comment: keyword, tags: [tagAlice] })
    const bobLink = await createLinkAsUser(BOB, { comment: keyword, tags: [tagBob] })
    const { slug: unassignedSlug } = await insertUnassignedLink()

    const aliceList = (await (
      await fetchAsUser('/api/link/list?limit=999&status=all', ALICE)
    ).json()) as { links: { slug: string; ownerEmail?: string | null }[] }
    expect(aliceList.links.map((l) => l.slug)).toContain(aliceLink.slug)
    expect(aliceList.links.map((l) => l.slug)).not.toContain(bobLink.slug)
    expect(aliceList.links.map((l) => l.slug)).not.toContain(unassignedSlug)
    expect(aliceList.links.find((l) => l.slug === aliceLink.slug)?.ownerEmail).toBeUndefined()

    const aliceTags = (await (await fetchAsUser('/api/link/tags', ALICE)).json()) as {
      name: string
    }[]
    expect(aliceTags.map((t) => t.name)).toContain(tagAlice)
    expect(aliceTags.map((t) => t.name)).not.toContain(tagBob)

    const aliceSearch = (await (
      await fetchAsUser(`/api/link/search?q=${keyword}`, ALICE)
    ).json()) as { slug: string }[]
    expect(aliceSearch.map((l) => l.slug)).toEqual([aliceLink.slug])

    const aliceCount = (await (
      await fetchAsUser(`/api/link/count?q=${keyword}`, ALICE)
    ).json()) as { count: number }
    expect(aliceCount.count).toBe(1)

    // Non-admin owner query parameter is ignored.
    const aliceSpoof = (await (
      await fetchAsUser(`/api/link/list?owner=${encodeURIComponent(BOB)}`, ALICE)
    ).json()) as { links: { slug: string }[] }
    expect(aliceSpoof.links.map((l) => l.slug)).not.toContain(bobLink.slug)

    // Admin sees every link and can filter by owner or unassigned.
    const adminAll = (await (
      await fetchWithAuth('/api/link/list?limit=999&status=all')
    ).json()) as { links: { slug: string; ownerEmail?: string | null }[] }
    expect(adminAll.links.find((l) => l.slug === aliceLink.slug)?.ownerEmail).toBe(ALICE)
    expect(adminAll.links.find((l) => l.slug === unassignedSlug)?.ownerEmail).toBeNull()

    const adminAliceOnly = (await (
      await fetchWithAuth(`/api/link/list?limit=999&status=all&owner=${encodeURIComponent(ALICE)}`)
    ).json()) as { links: { slug: string }[] }
    expect(adminAliceOnly.links.map((l) => l.slug)).toContain(aliceLink.slug)
    expect(adminAliceOnly.links.map((l) => l.slug)).not.toContain(bobLink.slug)

    const adminUnassigned = (await (
      await fetchWithAuth(`/api/link/list?limit=999&status=all&owner=${UNASSIGNED_OWNER}`)
    ).json()) as { links: { slug: string }[] }
    expect(adminUnassigned.links.map((l) => l.slug)).toContain(unassignedSlug)
    expect(adminUnassigned.links.map((l) => l.slug)).not.toContain(aliceLink.slug)
  })
})

describe(
  'link ownership: single-link operations and upload isolation',
  { concurrent: false },
  () => {
    it('enforces 404 on foreign query, edit, delete, and upload, and 409 on foreign upsert or expired reclaim', async () => {
      const link = await createLinkAsUser(ALICE)

      expect((await fetchAsUser(`/api/link/query?slug=${link.slug}`, BOB)).status).toBe(404)
      expect((await fetchAsUser(`/api/link/query?slug=${link.slug}`, ALICE)).status).toBe(200)
      expect((await fetchWithAuth(`/api/link/query?slug=${link.slug}`)).status).toBe(200)

      expect(
        (
          await putJsonAsUser('/api/link/edit', BOB, {
            slug: link.slug,
            url: 'https://hijacked.example.com',
          })
        ).status,
      ).toBe(404)
      expect((await getD1Link(link.slug))?.url).toBe('https://example.com')

      expect(
        (
          await postJsonAsUser('/api/link/upsert', BOB, {
            slug: link.slug,
            url: 'https://hijacked.example.com',
          })
        ).status,
      ).toBe(409)
      expect(
        (
          await postJsonAsUser('/api/link/upsert', ALICE, {
            slug: link.slug,
            url: 'https://example.com',
          })
        ).status,
      ).toBe(200)

      // Foreign user cannot upload images under Alice's existing slug.
      const formData = new FormData()
      formData.append('file', new File([TEST_PNG_BYTES], 'test.png', { type: 'image/png' }))
      formData.append('slug', link.slug)
      expect(
        (await fetchAsUser('/api/upload/image', BOB, { method: 'POST', body: formData })).status,
      ).toBe(404)

      expect((await postJsonAsUser('/api/link/delete', BOB, { slug: link.slug })).status).toBe(404)
      expect(await getD1Link(link.slug)).not.toBeNull()

      // Foreign user cannot reclaim Alice's expired link.
      const past = Math.floor(Date.now() / 1000) - 60
      await db
        .update(links)
        .set({ expiration: past, effectiveExpiresAt: past })
        .where(eq(links.slug, link.slug))
      expect(
        (
          await postJsonAsUser('/api/link/create', BOB, {
            slug: link.slug,
            url: 'https://hijacked.example.com',
          })
        ).status,
      ).toBe(409)

      // Owner can edit & delete their own link.
      expect(
        (
          await putJsonAsUser('/api/link/edit', ALICE, {
            slug: link.slug,
            url: 'https://edited.example.com',
          })
        ).status,
      ).toBe(201)
      expect((await postJsonAsUser('/api/link/delete', ALICE, { slug: link.slug })).status).toBe(
        204,
      )
    })
  },
)

describe('link ownership: analytics scoping', { concurrent: false }, () => {
  it('blocks non-admins from querying foreign or unassigned link ids and allows admins', async () => {
    const aliceLink = await createLinkAsUser(ALICE)
    const { id: unassignedId } = await insertUnassignedLink()

    expect((await fetchAsUser(`/api/stats/counters?id=${aliceLink.id}`, BOB)).status).toBe(404)
    const batch = `/api/stats/metrics/batch?types=country,os&id=${aliceLink.id}&slug=${aliceLink.slug}`
    expect((await fetchAsUser(batch, BOB)).status).toBe(404)
    expect((await fetchAsUser(batch, ALICE)).status).toBe(200)
    expect((await fetchAsUser(`/api/stats/counters?id=${unassignedId}`, ALICE)).status).toBe(404)
    expect((await fetchAsUser(`/api/logs/events?id=${aliceLink.id}&limit=10`, BOB)).status).toBe(
      404,
    )
    expect((await fetchAsUser(`/api/stats/counters?id=${aliceLink.id}`, ALICE)).status).toBe(200)
    expect(
      (await fetchAsUser(`/api/stats/counters?id=${aliceLink.id}`, TEST_ADMIN_EMAIL)).status,
    ).toBe(200)
    expect((await fetchWithAuth(`/api/stats/counters?id=${aliceLink.id}`)).status).toBe(200)
  })
})

describe('link ownership: admin reassignment', { concurrent: false }, () => {
  it('lets admins reassign, unassign, and assign legacy links while blocking non-admins', async () => {
    const link = await createLinkAsUser(ALICE)
    expect(
      (await postJsonAsUser('/api/link/owner', ALICE, { slug: link.slug, ownerEmail: BOB })).status,
    ).toBe(403)
    expect(
      (await postJson('/api/link/owner', { slug: 'does-not-exist', ownerEmail: BOB })).status,
    ).toBe(404)
    expect(
      (await postJson('/api/link/owner', { slug: link.slug, ownerEmail: 'not-an-email' })).status,
    ).toBe(400)

    expect(
      (await postJson('/api/link/owner', { slug: link.slug, ownerEmail: 'BOB@EXAMPLE.COM' }))
        .status,
    ).toBe(200)
    expect((await getD1Link(link.slug))?.ownerEmail).toBe(BOB)
    expect((await fetchAsUser(`/api/link/query?slug=${link.slug}`, ALICE)).status).toBe(404)
    expect((await fetchAsUser(`/api/link/query?slug=${link.slug}`, BOB)).status).toBe(200)

    expect((await postJson('/api/link/owner', { slug: link.slug, ownerEmail: null })).status).toBe(
      200,
    )
    expect((await getD1Link(link.slug))?.ownerEmail).toBeNull()
    expect((await fetchAsUser(`/api/link/query?slug=${link.slug}`, BOB)).status).toBe(404)

    const { slug: unassignedSlug } = await insertUnassignedLink()
    expect(
      (await postJson('/api/link/owner', { slug: unassignedSlug, ownerEmail: ALICE })).status,
    ).toBe(200)
    expect((await fetchAsUser(`/api/link/query?slug=${unassignedSlug}`, ALICE)).status).toBe(200)

    const ownersResponse = await fetchWithAuth('/api/link/owners')
    expect(ownersResponse.status).toBe(200)
    const owners = (await ownersResponse.json()) as { email: string | null; count: number }[]
    expect(owners.some((o) => o.email === ALICE && o.count >= 1)).toBe(true)
  })
})
