import { createFileRoute } from '@tanstack/react-router'
import { DocsPageView } from '@/components/DocsPageView'
import { buildDocsHead } from '@/lib/seo'

function resolveRouteParams(splat?: string): { locale: string; slugs: string[] } {
  const parts = (splat ?? '').split('/').filter(Boolean)
  if (parts[0] === 'zh-CN')
    return { locale: 'zh-CN', slugs: parts.slice(1) }
  return { locale: 'en', slugs: parts }
}

export const Route = createFileRoute('/$')({
  head: ({ params }) => {
    const { locale, slugs } = resolveRouteParams(params._splat)
    return buildDocsHead(locale, slugs)
  },
  component: SplatDocsRoute,
})

function SplatDocsRoute() {
  const { _splat } = Route.useParams()
  const { locale, slugs } = resolveRouteParams(_splat)
  return <DocsPageView locale={locale} slugs={slugs} />
}
