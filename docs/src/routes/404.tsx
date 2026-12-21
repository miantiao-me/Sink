import { createFileRoute } from '@tanstack/react-router'

import { DocsPageView } from '@/components/DocsPageView'

export const Route = createFileRoute('/404')({
  head: () => ({
    meta: [
      { title: 'Page Not Found | Sink Documentation' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: () => <DocsPageView locale="en" slugs={['__not_found__']} />,
})
