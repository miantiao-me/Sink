const SOCIAL_BOTS = [
  'applebot',
  'bluesky',
  'discordbot',
  'embedly',
  'facebot',
  'facebookexternalhit',
  'kakaotalk-scrap',
  'line-poker',
  'linkedinbot',
  'linkexpanding',
  'mastodon',
  'meta-externalagent',
  'pinterestbot',
  'redditbot',
  'skypeuripreview',
  'slackbot',
  'slackbot-linkexpanding',
  'snapchat',
  'telegrambot',
  'tiktok',
  'twitterbot',
  'viber',
  'vkshare',
  'whatsapp',
]

export function isSocialBot(userAgent: string): boolean {
  const ua = userAgent.toLowerCase()
  return SOCIAL_BOTS.some((bot) => ua.includes(bot))
}

// Positions are persisted in double3. Older events read as zero.
export const trafficTypes = ['regular', 'bot', 'preview'] as const
export type TrafficType = (typeof trafficTypes)[number]

export function classifyTraffic(
  request: Pick<Request, 'method' | 'headers'>,
  ua: string,
  bot: boolean,
): TrafficType {
  if (
    request.method === 'HEAD' ||
    ['purpose', 'sec-purpose', 'x-purpose'].some((name) =>
      /\b(?:prefetch|preview|prerender)\b/i.test(request.headers.get(name) ?? ''),
    )
  )
    return 'preview'
  if (/Google-?Messages|MessagesPreview|iMessagePreview|LinkPreview/i.test(ua)) return 'preview'
  if (/applebot|meta-externalagent/i.test(ua)) return 'bot'
  // In-app browsers can include the app name in an otherwise ordinary browser UA.
  const inAppBrowser =
    /mozilla/i.test(ua) &&
    /tiktok|snapchat|viber|whatsapp|mastodon/i.test(ua) &&
    !/bot|facebookexternalhit/i.test(ua)
  if (!inAppBrowser && isSocialBot(ua)) return 'preview'
  return bot ? 'bot' : 'regular'
}
