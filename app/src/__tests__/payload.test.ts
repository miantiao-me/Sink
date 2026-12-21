import { describe, expect, it } from 'vitest'

import {
  appendTagsFromInput,
  buildLinkPayload,
  createInitialEditorFields,
  isEditorDirty,
  LINK_PASSWORD_MASK_PREFIX,
  validateEditorFields,
  validateGeoEntries,
} from '@/lib/api/payload'
import type { SinkLink } from '@/lib/api/types'

describe('LinkEditor payload assembly', () => {
  it('builds a clean create payload preserving slug case, global defaults, and Safe Browsing', () => {
    const fields = createInitialEditorFields(null, ' https://sink.cool ', {
      disableOg: false,
      redirectWithQuery: true,
    })
    fields.slug = ' My-Slug '
    fields.domain = ' sink.cool '
    fields.tags = ['Launch', 'launch', ' Mobile ']
    fields.comment = '  Hero CTA  '
    fields.hasPassword = true
    fields.passwordInput = 'secret123'
    fields.cloaking = true
    fields.disableOg = true
    fields.proxy = false
    fields.favicon = '/_assets/fav.png'
    fields.geoEntries = [
      { country: 'jp', url: ' https://jp.sink.cool ' },
      { country: '', url: '' },
    ]

    const payload = buildLinkPayload(fields, null, {
      disableOg: false,
      redirectWithQuery: true,
    })
    expect(payload.url).toBe('https://sink.cool')
    // Preserve user slug case so caseSensitive servers work as expected.
    expect(payload.slug).toBe('My-Slug')
    expect(payload.domain).toBe('sink.cool')
    expect(payload.comment).toBe('Hero CTA')
    expect(payload.tags).toEqual(['launch', 'mobile'])
    expect(payload.password).toBe('secret123')
    expect(payload.cloaking).toBe(true)
    // redirectWithQuery matches global default (true) -> omitted; disableOg overrides -> true.
    expect(payload.redirectWithQuery).toBeUndefined()
    expect(payload.disableOg).toBe(true)
    // unsafe omitted on create when false so server Safe Browsing still runs.
    expect(payload.unsafe).toBeUndefined()
    expect(payload.favicon).toBe('/_assets/fav.png')
    expect(payload.geo).toEqual({ JP: 'https://jp.sink.cool' })
    expect(payload.expiration).toBeUndefined()
  })

  it('preserves edit-mode password semantics and clears when switch is turned off', () => {
    const existing: SinkLink = {
      id: 'lnk_1',
      url: 'https://sink.cool',
      slug: 'docs',
      password: `${LINK_PASSWORD_MASK_PREFIX}•••123`,
    }

    // 1. Toggle on + empty input => omit password so server keeps stored secret.
    const keepFields = createInitialEditorFields(existing)
    expect(keepFields.hasPassword).toBe(true)
    expect(buildLinkPayload(keepFields, existing).password).toBeUndefined()

    // 2. Toggle off even if a draft password was typed => explicit "" clears stored password.
    const clearFields = createInitialEditorFields(existing)
    clearFields.passwordInput = 'typed-then-disabled'
    clearFields.hasPassword = false
    expect(buildLinkPayload(clearFields, existing).password).toBe('')

    // 3. New password entered while toggle on => replaces stored password.
    const replaceFields = createInitialEditorFields(existing)
    replaceFields.passwordInput = '  new-pass  '
    expect(buildLinkPayload(replaceFields, existing).password).toBe('new-pass')
    expect(isEditorDirty(replaceFields, keepFields, true)).toBe(true)

    // 4. Whitespace-only input does not accidentally wipe stored password.
    const blankFields = createInitialEditorFields(existing)
    blankFields.passwordInput = '   '
    expect(buildLinkPayload(blankFields, existing).password).toBeUndefined()
  })

  it('clears existing geo map with empty object when all rules are removed in edit mode', () => {
    const existing: SinkLink = {
      id: 'lnk_geo',
      url: 'https://sink.cool',
      slug: 'global',
      geo: { US: 'https://us.sink.cool' },
    }

    const initial = createInitialEditorFields(existing)
    expect(initial.geoEntries).toEqual([{ country: 'US', url: 'https://us.sink.cool' }])

    const cleared = { ...initial, geoEntries: [] }
    expect(isEditorDirty(cleared, initial, true)).toBe(true)
    expect(buildLinkPayload(cleared, existing).geo).toEqual({})
  })

  it('validates expiration, reserved slugs, password requirements, OG limits, and redirects', () => {
    const nowSec = 1_800_000_000

    // Past expiration blocked before hitting server 400.
    const expiredExisting: SinkLink = {
      id: 'lnk_exp',
      url: 'https://sink.cool',
      slug: 'old',
      expiration: nowSec - 60,
    }
    const expFields = createInitialEditorFields(expiredExisting)
    expect(validateEditorFields(expFields, { existing: expiredExisting, nowSec })).toMatchObject({
      kind: 'expiration',
    })

    // Turning off expiration clears the validation error.
    expFields.hasExpiration = false
    expect(validateEditorFields(expFields, { existing: expiredExisting, nowSec })).toBeNull()

    // Reserved slug & invalid slug format rejected on create.
    const reserved = createInitialEditorFields(null, 'https://sink.cool')
    reserved.slug = 'Dashboard'
    expect(validateEditorFields(reserved, { nowSec })).toMatchObject({
      kind: 'slug',
    })

    const badSlug = createInitialEditorFields(null, 'https://sink.cool')
    badSlug.slug = 'bad_slug'
    expect(validateEditorFields(badSlug, { nowSec })).toMatchObject({
      kind: 'slug',
    })

    // Empty password when toggle enabled on new link rejected.
    const emptyPwd = createInitialEditorFields(null, 'https://sink.cool')
    emptyPwd.hasPassword = true
    emptyPwd.passwordInput = '   '
    expect(validateEditorFields(emptyPwd, { nowSec })).toMatchObject({
      kind: 'password',
    })

    // Image > 128 chars or bad favicon rejected.
    const longImage = createInitialEditorFields(null, 'https://sink.cool')
    longImage.image = `https://cdn.example.com/${'a'.repeat(120)}.png`
    expect(validateEditorFields(longImage, { nowSec })).toMatchObject({
      kind: 'og',
    })

    const badFavicon = createInitialEditorFields(null, 'https://sink.cool')
    badFavicon.favicon = '//evil.example.com/icon.png'
    expect(validateEditorFields(badFavicon, { nowSec })).toMatchObject({
      kind: 'og',
    })

    // Invalid Apple redirect rejected.
    const badApple = createInitialEditorFields(null, 'https://sink.cool')
    badApple.apple = 'not-a-url'
    expect(validateEditorFields(badApple, { nowSec })).toMatchObject({
      kind: 'redirects',
    })
  })

  it('validates geo redirect entries', () => {
    expect(validateGeoEntries([{ country: 'US', url: 'https://us.example.com' }])).toBeNull()
    expect(validateGeoEntries([{ country: 'USA', url: 'https://us.example.com' }])).toContain(
      '2-letter ISO',
    )
    expect(validateGeoEntries([{ country: 'US', url: 'not-a-url' }])).toContain(
      'valid destination URL',
    )
    expect(
      validateGeoEntries([
        { country: 'US', url: 'https://a.example.com' },
        { country: 'us', url: 'https://b.example.com' },
      ]),
    ).toContain('Duplicate')
  })

  it('locks existing slug in edit mode and tracks tagDraft in dirty check', () => {
    const existing: SinkLink = {
      id: 'lnk_2',
      url: 'https://sink.cool',
      slug: 'original',
    }
    const fields = createInitialEditorFields(existing)
    fields.slug = 'attempted-change'
    expect(buildLinkPayload(fields, existing).slug).toBe('original')

    const clean = createInitialEditorFields(existing)
    expect(isEditorDirty(clean, clean, true, 'draft')).toBe(true)
  })

  it('parses and validates batched tag drafts consistently', () => {
    expect(appendTagsFromInput(['docs'], ' Launch, docs  mobile ')).toEqual({
      ok: true,
      tags: ['docs', 'launch', 'mobile'],
    })
    const tooLong = appendTagsFromInput([], `ok, ${'x'.repeat(33)}`)
    expect(tooLong.ok).toBe(false)
    expect(tooLong.tags).toEqual(['ok'])
  })
})
