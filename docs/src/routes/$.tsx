import { createFileRoute } from '@tanstack/react-router'

import { DocsPageView } from '@/components/DocsPageView'
import { buildDocsHead, resolveDocsSplat } from '@/lib/seo'
import { preloadDocsPage } from '@/lib/source'

export const Route = createFileRoute('/$')({
  loader: ({ params }) => {
    const { locale, slugs } = resolveDocsSplat(params._splat)
    return preloadDocsPage(locale, slugs)
  },
  head: ({ params }) => {
    const { locale, slugs } = resolveDocsSplat(params._splat)
    return buildDocsHead(locale, slugs)
  },
  component: SplatDocsRoute,
})

function SplatDocsRoute() {
  const { _splat } = Route.useParams()
  const { locale, slugs } = resolveDocsSplat(_splat)
  return <DocsPageView locale={locale} slugs={slugs} />
}
