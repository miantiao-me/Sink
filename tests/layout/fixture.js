// Loaded by agent-browser before the app. Hold responses until the skeleton is measured.
const gate = new Promise((resolve) => {
  window.releaseLayout = resolve
})
window.metricRequests = []
const links = Array.from({ length: 12 }, (_, index) => ({
  id: 'item' + index,
  slug: 'item' + index,
  url: 'https://example.invalid/' + index,
  createdAt: 1780000000,
  updatedAt: 1780000000,
}))

if (location.hostname === 'localhost') {
  localStorage.setItem('SinkSiteToken', 'test-layout')
} else if (location.hostname === '127.0.0.1') {
  const hook = { addListener() {}, removeListener() {} }
  const local = {
    onChanged: hook,
    async get() {
      await gate
      return {
        'sink.instances': [
          { id: 'demo', origin: 'https://example.invalid', siteToken: 'test-layout' },
        ],
        'sink.activeInstanceId': 'demo',
        'sink.preferences': { locale: 'zh-CN', theme: 'light' },
      }
    },
  }
  window.browser = {
    runtime: {
      sendMessage: async () => ({ url: links[0].url }),
      onMessage: hook,
      id: 'demo',
      getURL: (key) => key,
    },
    storage: { local, onChanged: hook },
    tabs: { query: async () => [{ id: 1, url: links[0].url }] },
    permissions: { contains: async () => true, onAdded: hook, onRemoved: hook },
    i18n: { getUILanguage: () => 'zh-CN' },
  }
  Object.assign(window.chrome, window.browser)
}

const originalFetch = window.fetch.bind(window)
window.fetch = async (input, ...args) => {
  const { pathname: path, searchParams } = new URL(input.url || input, location.href)
  if (!path.startsWith('/api/')) return originalFetch(input, ...args)
  if (path === '/api/verify') return Response.json({ isAdmin: true, authMethod: 'site-token' })
  if (path === '/api/link/migration/status') return Response.json({ completed: true })
  if (path === '/api/link/tags') return Response.json([])
  await gate
  if (path === '/api/link/list') return Response.json({ links, list_complete: true })
  if (path === '/api/link/query') {
    return Response.json(links.find((link) => link.slug === searchParams.get('slug')) ?? null)
  }
  if (path === '/api/stats/counters')
    return Response.json({ data: [{ visits: 120, visitors: 100, referers: 12 }] })
  if (path === '/api/stats/views')
    return Response.json({
      data: links.map((_, i) => ({
        time: new Date(Date.now() - (links.length - i) * 86400000).toISOString().slice(0, 10),
        visits: 10,
        visitors: 8,
      })),
    })
  if (path.startsWith('/api/stats/metrics')) window.metricRequests.push(path)
  if (path === '/api/stats/metrics/batch') {
    return Response.json({
      data: Object.fromEntries(
        searchParams
          .get('types')
          .split(',')
          .map((type) => [type, [{ name: 'US', count: 120 }]]),
      ),
    })
  }
  if (path === '/api/stats/metrics') return Response.json({ data: [{ name: 'US', count: 120 }] })
  return Response.json([])
}
