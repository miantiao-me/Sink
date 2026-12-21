import { createFileRoute } from '@tanstack/react-router'

import { DocsPageView } from '@/components/DocsPageView'
import { buildDocsHead, resolveDocsSplat } from '@/lib/seo'

export const Route = createFileRoute('/$')({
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
