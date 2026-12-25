import { createRouter } from '@tanstack/react-router'
import { parseQuery, stringifyQuery } from 'ufo'

import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    parseSearch: parseQuery,
    stringifySearch: (search) => {
      const query = stringifyQuery(search)
      return query ? `?${query}` : ''
    },
    scrollRestoration: true,
    scrollToTopSelectors: ['#dashboard-main'],
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
