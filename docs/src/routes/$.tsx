import { createFileRoute } from '@tanstack/react-router'
import { DocsPageView } from '@/components/DocsPageView'
import { source } from '@/lib/source'

const SITE_URL = 'https://docs.sink.cool'

function resolveRouteParams(splat?: string): { locale: string, slugs: string[] } {
  const parts = (splat ?? '').split('/').filter(Boolean)
  if (parts[0] === 'zh-CN')
    return { locale: 'zh-CN', slugs: parts.slice(1) }
  return { locale: 'en', slugs: parts }
}

export const Route = createFileRoute('/$')({
  head: ({ params }) => {
    const { locale, slugs } = resolveRouteParams(params._splat)
    const page = source.getPage(slugs, locale)
    const isChinese = locale === 'zh-CN'
    const suffix = isChinese ? 'Sink 文档' : 'Sink Documentation'
    const title = page?.data.title ? `${page.data.title} | ${suffix}` : suffix
    const description = page?.data.description ?? ''
    const enPath = slugs.length ? `/${slugs.join('/')}` : '/'
    const zhPath = slugs.length ? `/zh-CN/${slugs.join('/')}` : '/zh-CN'
    const canonical = `${SITE_URL}${isChinese ? zhPath : enPath}`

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
      links: [
        { rel: 'canonical', href: canonical },
        { rel: 'alternate', hrefLang: 'en-US', href: `${SITE_URL}${enPath}` },
        { rel: 'alternate', hrefLang: 'zh-CN', href: `${SITE_URL}${zhPath}` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}${enPath}` },
      ],
    }
  },
  component: SplatDocsRoute,
})

function SplatDocsRoute() {
  const { _splat } = Route.useParams()
  const { locale, slugs } = resolveRouteParams(_splat)
  return <DocsPageView locale={locale} slugs={slugs} />
}
