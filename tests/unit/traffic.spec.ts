import { expect, it } from 'vite-plus/test'

import { classifyTraffic } from '../../server/services/analytics/traffic'
it('prioritizes explicit previews over crawler detection and keeps browser visits', () => {
  const request = new Request('https://example.org/')
  expect(classifyTraffic(request, 'Mozilla/5.0 (Linux) TikTok', false)).toBe('regular')
  expect(classifyTraffic(request, '', false)).toBe('regular')
  expect(classifyTraffic(request, 'Googlebot', true)).toBe('bot')
  expect(classifyTraffic(request, 'Slackbot-LinkExpanding', true)).toBe('preview')
  expect(classifyTraffic(request, 'GoogleMessages', false)).toBe('preview')
  expect(classifyTraffic(new Request(request, { method: 'HEAD' }), '', false)).toBe('preview')
  for (const header of ['Purpose', 'Sec-Purpose', 'X-Purpose']) {
    expect(
      classifyTraffic(
        new Request(request, { headers: { [header]: 'prefetch;prerender' } }),
        '',
        false,
      ),
    ).toBe('preview')
  }
})
