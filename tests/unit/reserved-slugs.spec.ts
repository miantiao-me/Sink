import { chooseSlug, parseReservedSlugs } from '../../shared/utils/reserved-slugs'

it('keeps built-ins, folds case and reserves only complete slugs', () => {
  const reserved = parseReservedSlugs(' Admin , , LOGIN,admin')
  expect(reserved).toEqual(['dashboard', 'admin', 'login'])
  const candidates = ['Admin', 'login', 'admin-panel']
  expect(chooseSlug(() => candidates.shift()!, reserved)).toBe('admin-panel')
  expect(chooseSlug(() => 'admin', reserved)).toBe('')
})
