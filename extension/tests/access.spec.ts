import { expect, it } from 'vite-plus/test'

import { parseAccessHeaders } from '#shared/utils/access'

it('pastes both service token headers in either order', () => {
  expect(
    parseAccessHeaders('CF-Access-Client-Secret: test\r\nCF-Access-Client-Id: example.access'),
  ).toEqual({ id: 'example.access', secret: 'test' })
  expect(
    parseAccessHeaders('curl -H "cf-access-client-id: foo" -H "cf-access-client-secret: bar"'),
  ).toEqual({ id: 'foo', secret: 'bar' })
})
it('does not split plain values or take a missing value from the next line', () => {
  expect(parseAccessHeaders('example.access')).toBeUndefined()
  expect(parseAccessHeaders('CF-Access-Client-Id:\nCF-Access-Client-Secret: test')).toEqual({
    secret: 'test',
  })
})
