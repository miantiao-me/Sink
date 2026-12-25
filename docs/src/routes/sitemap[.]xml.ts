import { createFileRoute } from '@tanstack/react-router'

import { docsUrls } from '@/lib/seo'
import { source } from '@/lib/source'

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function buildSitemapXml(): string {
  const enPages = source.getPages('en')
  const zhSlugs = new Set(source.getPages('zh-CN').map((page) => page.slugs.join('/')))

  const entries: string[] = []
  for (const page of enPages) {
    const { en, zh, alternates } = docsUrls(page.slugs)
    const hasZh = zhSlugs.has(page.slugs.join('/'))
    const links = hasZh
      ? alternates
          .map(
            ({ hrefLang, href }) =>
              `\n    <xhtml:link rel="alternate" hreflang="${hrefLang}" href="${escapeXml(href)}" />`,
          )
          .join('')
      : ''

    for (const url of hasZh ? [en, zh] : [en]) {
      entries.push(`  <url>\n    <loc>${escapeXml(url)}</loc>${links}\n  </url>`)
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () =>
        new Response(buildSitemapXml(), {
          headers: {
            'content-type': 'application/xml; charset=utf-8',
          },
        }),
    },
  },
})
