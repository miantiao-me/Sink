import { describe, expect, it } from 'vitest'
import { normalizeDomain, parseConfiguredDomains } from '#shared/utils/domain'

describe('domain utilities', () => {
  it('normalizes hosts, origins, ports, and trailing slashes', () => {
    expect(normalizeDomain('Go.Example.com')).toBe('go.example.com')
    expect(normalizeDomain('https://Go.Example.com/')).toBe('go.example.com')
    expect(normalizeDomain('http://localhost:7465/')).toBe('localhost:7465')
    expect(normalizeDomain('go.example.com:8787')).toBe('go.example.com:8787')
    expect(normalizeDomain('https://go.example.com:443')).toBe('go.example.com')
  })

  it('rejects invalid domains with paths, queries, credentials, or unsupported schemes', () => {
    expect(normalizeDomain('')).toBeUndefined()
    expect(normalizeDomain('   ')).toBeUndefined()
    expect(normalizeDomain('go.example.com/path')).toBeUndefined()
    expect(normalizeDomain('go.example.com?a=1')).toBeUndefined()
    expect(normalizeDomain('go.example.com#hash')).toBeUndefined()
    expect(normalizeDomain('user:pass@go.example.com')).toBeUndefined()
    expect(normalizeDomain('ftp://go.example.com')).toBeUndefined()
    expect(normalizeDomain('not a host')).toBeUndefined()
  })

  it('parses comma-separated NUXT_PUBLIC_DOMAINS with deduplication and normalization', () => {
    expect(parseConfiguredDomains('')).toEqual([])
    expect(parseConfiguredDomains(undefined)).toEqual([])
    expect(parseConfiguredDomains(' https://Go.Example.com/ , s.example.com, go.example.com, invalid/path ')).toEqual([
      'go.example.com',
      's.example.com',
    ])
  })
})
