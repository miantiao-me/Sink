import { source } from '@/lib/source'

export const DOCS_SITE_URL = 'https://docs.sink.cool'
export const GITHUB_REPO_URL = 'https://github.com/miantiao-me/Sink'
export const DEFAULT_DESCRIPTION =
  'A Simple, Speedy, Secure, and Serverless Link Shortener with Analytics, Running Entirely on Cloudflare.'

export type DocsLocale = 'en' | 'zh-CN'

export function getLocaleFromPathname(pathname: string): DocsLocale {
  return pathname === '/zh-CN' || pathname.startsWith('/zh-CN/') ? 'zh-CN' : 'en'
}

export function resolveDocsSplat(splat?: string): { locale: DocsLocale; slugs: string[] } {
  const parts = (splat ?? '').split('/').filter(Boolean)
  if (parts[0] === 'zh-CN') return { locale: 'zh-CN', slugs: parts.slice(1) }
  return { locale: 'en', slugs: parts }
}

export function docsUrls(slugs: string[]) {
  const path = slugs.join('/')
  const en = `${DOCS_SITE_URL}/${path}`
  const zh = `${DOCS_SITE_URL}/zh-CN${path ? `/${path}` : ''}`
  const alternates = [
    { rel: 'alternate', hrefLang: 'en-US', href: en },
    { rel: 'alternate', hrefLang: 'zh-CN', href: zh },
    { rel: 'alternate', hrefLang: 'x-default', href: en },
  ]
  return { en, zh, alternates }
}

export function buildNotFoundHead(locale: string) {
  const isChinese = locale === 'zh-CN'
  return {
    meta: [
      { title: isChinese ? '页面未找到 | Sink 文档' : 'Page Not Found | Sink Documentation' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }
}

export function buildDocsHead(locale: string, slugs: string[]) {
  const page = source.getPage(slugs, locale)
  if (!page) return buildNotFoundHead(locale)

  const isChinese = locale === 'zh-CN'
  const siteSuffix = isChinese ? 'Sink 文档' : 'Sink Documentation'
  const rawTitle = page.data.title?.trim()
  const title =
    !rawTitle || slugs.length === 0 || rawTitle === siteSuffix
      ? siteSuffix
      : `${rawTitle} | ${siteSuffix}`
  const description = page.data.description ?? DEFAULT_DESCRIPTION
  const { en, zh, alternates } = docsUrls(slugs)
  const canonical = isChinese ? zh : en

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:type', content: 'website' },
      { property: 'og:image', content: 'https://sink.cool/banner.png' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: canonical }, ...alternates],
  }
}
