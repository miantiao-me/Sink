import { createFileRoute } from '@tanstack/react-router'

import { DocsPageView } from '@/components/DocsPageView'
import { buildDocsHead } from '@/lib/seo'

export const Route = createFileRoute('/')({
  head: () => buildDocsHead('en', []),
  component: () => <DocsPageView locale="en" slugs={[]} />,
})
