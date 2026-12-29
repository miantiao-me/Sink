import { resolveConfiguredSlugLength, DEFAULT_SLUG_LENGTH } from '../../shared/config/app'
import { MAX_SLUG_LENGTH } from '../../shared/config/link-defaults'
import { chooseSlug, parseReservedSlugs } from '../../shared/utils/reserved-slugs'

it('keeps built-ins, folds case and reserves only complete slugs', () => {
  const reserved = parseReservedSlugs(' Admin , , LOGIN,admin')
  expect(reserved).toEqual(['dashboard', 'admin', 'login'])
  const candidates = ['Admin', 'login', 'admin-panel']
  expect(chooseSlug(() => candidates.shift()!, reserved)).toBe('admin-panel')
  expect(chooseSlug(() => 'admin', reserved)).toBe('')
})

it('keeps generated slugs within the accepted length', () => {
  expect(resolveConfiguredSlugLength(String(MAX_SLUG_LENGTH))).toBe(MAX_SLUG_LENGTH)
  for (const invalid of ['0', '1.5', String(MAX_SLUG_LENGTH + 1)])
    expect(resolveConfiguredSlugLength(invalid)).toBe(DEFAULT_SLUG_LENGTH)
})
