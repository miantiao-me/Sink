import {
  hashLinkPassword,
  normalizeLinkPasswordForStorage,
  verifyLinkPassword,
} from '../../server/utils/link-password'
import {
  formatMaskedLinkPasswordPlaceholder,
  LINK_PASSWORD_MASK_FALLBACK,
  LINK_PASSWORD_MASK_PREFIX,
  LINK_PASSWORD_NO_TAIL_MARKER,
  maskLinkPassword,
} from '../../shared/utils/link-password'
import {
  createDuplicateLinkValues,
  createLinkFormInitialValues,
  getInitialLinkAdvancedSections,
  getLinkUrlValidationError,
  normalizeLinkFormSubmitPayload,
} from '../../src/lib/link-form'

vi.mock('#shared/utils/link-password', async () => import('../../shared/utils/link-password'))

describe('link form values', () => {
  it('creates the current defaults for a new link', () => {
    expect(createLinkFormInitialValues({})).toEqual({
      url: '',
      slug: '',
      domain: '',
      comment: '',
      tags: [],
      expiration: undefined,
      google: '',
      apple: '',
      title: '',
      description: '',
      image: '',
      favicon: '',
      cloaking: false,
      redirectWithQuery: false,
      disableOg: false,
      proxy: false,
      password: '',
      unsafe: false,
      geo: [],
    })
  })

  it('maps stored expiration and geo records into editable values', () => {
    const expiration = Math.floor(new Date(2030, 0, 2, 12).getTime() / 1000)

    const values = createLinkFormInitialValues({
      expiration,
      geo: { us: ' https://us.example.com ', CA: 'https://ca.example.com' },
    })

    expect(values.expiration?.getFullYear()).toBe(2030)
    expect(values.expiration?.getMonth()).toBe(0)
    expect(values.expiration?.getDate()).toBe(2)
    expect(values.geo).toEqual([
      { country: 'us', url: ' https://us.example.com ' },
      { country: 'CA', url: 'https://ca.example.com' },
    ])
  })

  it('expands advanced sections only for effective global-switch overrides and other set fields', () => {
    expect(getInitialLinkAdvancedSections({})).toEqual([])
    expect(getInitialLinkAdvancedSections({ redirectWithQuery: false, disableOg: false })).toEqual(
      [],
    )
    expect(
      getInitialLinkAdvancedSections(
        { redirectWithQuery: true, disableOg: true },
        { redirectWithQuery: true, disableOg: true },
      ),
    ).toEqual([])

    expect(getInitialLinkAdvancedSections({ redirectWithQuery: true })).toEqual(['link_settings'])
    expect(
      getInitialLinkAdvancedSections({ redirectWithQuery: false }, { redirectWithQuery: true }),
    ).toEqual(['link_settings'])
    expect(getInitialLinkAdvancedSections({ disableOg: true })).toEqual(['og'])
    expect(getInitialLinkAdvancedSections({ disableOg: false }, { disableOg: true })).toEqual([
      'og',
    ])

    expect(
      getInitialLinkAdvancedSections({
        title: 'Example',
        apple: 'https://apps.apple.com/app/example',
        cloaking: true,
        geo: { US: 'https://us.example.com' },
      }),
    ).toEqual(['og', 'device', 'link_settings', 'geo'])
  })
})

describe('duplicate link values', () => {
  const now = 1_800_000_000
  const source = {
    id: 'source-id',
    slug: 'spring',
    url: 'https://example.com/sale',
    domain: 'go.example.com',
    comment: 'Spring sale',
    tags: ['sale'],
    title: 'Sale',
    image: '/_assets/images/spring/cover.png',
    cloaking: true,
    redirectWithQuery: false,
    geo: { US: 'https://us.example.com' },
    createdAt: now - 100,
    updatedAt: now - 50,
    ownerEmail: 'owner@example.com',
  }

  it('copies the settings without the identity of the source link', () => {
    expect(createDuplicateLinkValues(source, now)).toEqual({
      url: 'https://example.com/sale',
      domain: 'go.example.com',
      comment: 'Spring sale',
      tags: ['sale'],
      title: 'Sale',
      image: '/_assets/images/spring/cover.png',
      cloaking: true,
      redirectWithQuery: false,
      geo: { US: 'https://us.example.com' },
    })
  })

  it('leaves the masked password out of the form and the create payload', () => {
    const values = createDuplicateLinkValues(
      { ...source, password: `${LINK_PASSWORD_MASK_PREFIX}•••ret` },
      now,
    )

    expect(values).not.toHaveProperty('password')
    const form = createLinkFormInitialValues(values)
    expect(form.password).toBe('')
    expect(normalizeLinkFormSubmitPayload(form, false).password).toBeUndefined()
  })

  it('preserves an exact expiration on save unless the date is changed or cleared', () => {
    const expiration = now + 60
    const values = createLinkFormInitialValues(
      createDuplicateLinkValues({ ...source, expiration }, now),
    )
    const submit = (date?: Date) =>
      normalizeLinkFormSubmitPayload({ ...values, expiration: date }, false).expiration
    expect(submit(values.expiration)).toBe(expiration)
    expect(submit()).toBeUndefined()
    expect(submit(new Date(2030, 0, 1))).toBe(new Date(2030, 0, 1).getTime() / 1000)
  })

  it('keeps a future expiration and drops one that has passed', () => {
    expect(createDuplicateLinkValues({ ...source, expiration: now + 60 }, now).expiration).toBe(
      now + 60,
    )
    expect(createDuplicateLinkValues({ ...source, expiration: now }, now)).not.toHaveProperty(
      'expiration',
    )
  })
})

describe('link URL validation', () => {
  it('distinguishes required, invalid, and over-limit URLs', () => {
    expect(getLinkUrlValidationError('  ', 20)).toEqual({ kind: 'required' })
    expect(getLinkUrlValidationError('not a URL', 20)).toEqual({ kind: 'invalid' })
    expect(getLinkUrlValidationError('https://example.com/long', 20)).toEqual({
      kind: 'too_long',
      length: 24,
    })
  })

  it('accepts complete URLs and optional empty values', () => {
    expect(getLinkUrlValidationError('https://example.com', 100)).toBeUndefined()
    expect(getLinkUrlValidationError('', 100, true)).toBeUndefined()
  })
})

describe('link form submit payload', () => {
  function formValues(overrides: Partial<ReturnType<typeof createLinkFormInitialValues>> = {}) {
    return {
      ...createLinkFormInitialValues({}),
      url: 'https://example.com',
      slug: 'example',
      ...overrides,
    }
  }

  it('preserves an edited masked password by submitting undefined', () => {
    const payload = normalizeLinkFormSubmitPayload(
      formValues({
        password: `${LINK_PASSWORD_MASK_PREFIX}•••ret`,
      }),
      true,
    )

    expect(payload.password).toBeUndefined()
  })

  it('submits an explicit replacement password', () => {
    const payload = normalizeLinkFormSubmitPayload(formValues({ password: 'replacement' }), true)

    expect(payload.password).toBe('replacement')
  })

  it('clears an existing password with an empty string', () => {
    const payload = normalizeLinkFormSubmitPayload(formValues({ password: '' }), true)

    expect(payload.password).toBe('')
  })

  it('omits an empty password when creating a link', () => {
    const payload = normalizeLinkFormSubmitPayload(formValues({ password: '' }), false)

    expect(payload.password).toBeUndefined()
  })

  it('maps stored redirectWithQuery states against the global default between switch booleans and optional overrides', () => {
    expect(createLinkFormInitialValues({}).redirectWithQuery).toBe(false)
    expect(createLinkFormInitialValues({ redirectWithQuery: true }).redirectWithQuery).toBe(true)
    expect(createLinkFormInitialValues({ redirectWithQuery: false }).redirectWithQuery).toBe(false)
    expect(createLinkFormInitialValues({}, { redirectWithQuery: true }).redirectWithQuery).toBe(
      true,
    )
    expect(
      createLinkFormInitialValues({ redirectWithQuery: false }, { redirectWithQuery: true })
        .redirectWithQuery,
    ).toBe(false)

    expect(
      normalizeLinkFormSubmitPayload(formValues({ redirectWithQuery: false }), false)
        .redirectWithQuery,
    ).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ redirectWithQuery: false }), true)
        .redirectWithQuery,
    ).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ redirectWithQuery: true }), false)
        .redirectWithQuery,
    ).toBe(true)
    expect(
      normalizeLinkFormSubmitPayload(formValues({ redirectWithQuery: true }), true, {
        redirectWithQuery: true,
      }).redirectWithQuery,
    ).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ redirectWithQuery: false }), true, {
        redirectWithQuery: true,
      }).redirectWithQuery,
    ).toBe(false)
  })

  it('maps stored disableOg states against the global default between switch booleans and optional overrides', () => {
    expect(createLinkFormInitialValues({}).disableOg).toBe(false)
    expect(createLinkFormInitialValues({ disableOg: true }).disableOg).toBe(true)
    expect(createLinkFormInitialValues({ disableOg: false }).disableOg).toBe(false)
    expect(createLinkFormInitialValues({}, { disableOg: true }).disableOg).toBe(true)
    expect(createLinkFormInitialValues({ disableOg: false }, { disableOg: true }).disableOg).toBe(
      false,
    )

    expect(
      normalizeLinkFormSubmitPayload(formValues({ disableOg: false }), false).disableOg,
    ).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ disableOg: false }), true).disableOg,
    ).toBeUndefined()
    expect(normalizeLinkFormSubmitPayload(formValues({ disableOg: true }), false).disableOg).toBe(
      true,
    )
    expect(
      normalizeLinkFormSubmitPayload(formValues({ disableOg: true }), true, { disableOg: true })
        .disableOg,
    ).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ disableOg: false }), true, { disableOg: true })
        .disableOg,
    ).toBe(false)
  })

  it('passes proxy and cloaking through untouched; exclusivity belongs to the visible switches', () => {
    expect(
      normalizeLinkFormSubmitPayload(formValues({ proxy: true, cloaking: true }), true),
    ).toMatchObject({ proxy: true, cloaking: true })
    expect(normalizeLinkFormSubmitPayload(formValues({ cloaking: true }), false)).toMatchObject({
      cloaking: true,
      proxy: false,
    })
  })

  it('normalizes geo rows into the current record representation', () => {
    const payload = normalizeLinkFormSubmitPayload(
      formValues({
        geo: [
          { country: ' us ', url: ' https://first.example.com ' },
          { country: '', url: 'https://missing-country.example.com' },
          { country: 'ca', url: '   ' },
          { country: 'US', url: 'https://last.example.com' },
        ],
      }),
      false,
    )

    expect(payload.geo).toEqual({ US: 'https://last.example.com' })
    expect(normalizeLinkFormSubmitPayload(formValues(), false).geo).toBeUndefined()
  })

  it('keeps expiration, optional field, and unsafe submission semantics', () => {
    const expiration = new Date(2030, 0, 2)
    const createPayload = normalizeLinkFormSubmitPayload(
      formValues({
        comment: '',
        google: '   ',
        apple: '',
        title: '',
        description: '',
        image: '',
        expiration,
        unsafe: false,
      }),
      false,
    )
    const expectedExpiration = Math.floor(new Date(2030, 0, 2).getTime() / 1000)

    expect(createPayload).toMatchObject({
      comment: undefined,
      google: '   ',
      apple: undefined,
      title: undefined,
      description: undefined,
      image: undefined,
      expiration: expectedExpiration,
      unsafe: undefined,
    })
    expect(normalizeLinkFormSubmitPayload(formValues({ unsafe: false }), true).unsafe).toBe(false)
    expect(normalizeLinkFormSubmitPayload(formValues(), false).expiration).toBeUndefined()
  })

  it('maps link domain between initial values and submit payload', () => {
    expect(createLinkFormInitialValues({ domain: 'go.example.com' }).domain).toBe('go.example.com')
    expect(normalizeLinkFormSubmitPayload(formValues({ domain: '' }), false).domain).toBeUndefined()
    expect(normalizeLinkFormSubmitPayload(formValues({ domain: '' }), true).domain).toBeUndefined()
    expect(
      normalizeLinkFormSubmitPayload(formValues({ domain: 'go.example.com' }), false).domain,
    ).toBe('go.example.com')
  })
})

describe('link password masking and hashing', () => {
  it('omits plaintext tail hints for passwords shorter than 6 characters', async () => {
    expect(maskLinkPassword('989')).toBe(
      `${LINK_PASSWORD_MASK_PREFIX}${LINK_PASSWORD_MASK_FALLBACK}`,
    )
    expect(maskLinkPassword('12345')).toBe(
      `${LINK_PASSWORD_MASK_PREFIX}${LINK_PASSWORD_MASK_FALLBACK}`,
    )
    expect(formatMaskedLinkPasswordPlaceholder(maskLinkPassword('989'))).toBe(
      LINK_PASSWORD_MASK_FALLBACK,
    )

    const shortHash = await hashLinkPassword('989')
    expect(shortHash.endsWith(`:${LINK_PASSWORD_NO_TAIL_MARKER}`)).toBe(true)
    expect(maskLinkPassword(shortHash)).toBe(
      `${LINK_PASSWORD_MASK_PREFIX}${LINK_PASSWORD_MASK_FALLBACK}`,
    )
    await expect(verifyLinkPassword('989', shortHash)).resolves.toBe(true)
    await expect(verifyLinkPassword('988', shortHash)).resolves.toBe(false)
    await expect(normalizeLinkPasswordForStorage(shortHash)).resolves.toBe(shortHash)
  })

  it('retains 3-character tail hints in placeholders for passwords with at least 6 characters', async () => {
    expect(maskLinkPassword('123456')).toBe(`${LINK_PASSWORD_MASK_PREFIX}•••456`)
    expect(formatMaskedLinkPasswordPlaceholder(maskLinkPassword('123456'))).toBe('•••456')

    const longHash = await hashLinkPassword('secret989')
    expect(maskLinkPassword(longHash)).toBe(`${LINK_PASSWORD_MASK_PREFIX}•••989`)
    expect(formatMaskedLinkPasswordPlaceholder(maskLinkPassword(longHash))).toBe('•••989')
    await expect(verifyLinkPassword('secret989', longHash)).resolves.toBe(true)

    // Hashes without a tail segment still verify cleanly.
    const hashWithoutTail = longHash.split(':').slice(0, 5).join(':')
    expect(maskLinkPassword(hashWithoutTail)).toBe(
      `${LINK_PASSWORD_MASK_PREFIX}${LINK_PASSWORD_MASK_FALLBACK}`,
    )
    await expect(verifyLinkPassword('secret989', hashWithoutTail)).resolves.toBe(true)
  })
})

it('resolves relative expiration at submission even when the editor has been open', () => {
  vi.useFakeTimers()
  try {
    const values = createLinkFormInitialValues({})
    vi.setSystemTime(1_800_000_000_000)
    expect(normalizeLinkFormSubmitPayload({ ...values, duration: '1h' }, false).expiration).toBe(
      1_800_003_600,
    )
    vi.advanceTimersByTime(600_000)
    expect(
      normalizeLinkFormSubmitPayload(
        { ...values, duration: { amount: 15, unit: 'minutes' } },
        false,
      ).expiration,
    ).toBe(1_800_001_500)
  } finally {
    vi.useRealTimers()
  }
})
