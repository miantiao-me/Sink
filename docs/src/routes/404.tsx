import { createFileRoute } from '@tanstack/react-router'

import { DocsNotFoundView } from '@/components/DocsPageView'
import { buildNotFoundHead } from '@/lib/seo'

export const Route = createFileRoute('/404')({
  head: () => buildNotFoundHead('en'),
  component: () => <DocsNotFoundView locale="en" />,
})
