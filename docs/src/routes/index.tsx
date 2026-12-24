import { createFileRoute } from '@tanstack/react-router'

import { DocsPageView } from '@/components/DocsPageView'
import { buildDocsHead } from '@/lib/seo'
import { preloadDocsPage } from '@/lib/source'

export const Route = createFileRoute('/')({
  loader: () => preloadDocsPage('en', []),
  head: () => buildDocsHead('en', []),
  component: () => <DocsPageView locale="en" slugs={[]} />,
})
