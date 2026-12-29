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
Object.assign(links[0], { password: '•••ret', expiration: 2_000_000_000 })

if (location.hostname === 'localhost') {
  localStorage.setItem('SinkSiteToken', 'test-layout')
  document.cookie = 'sink_i18n_redirected=zh-CN; path=/'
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

function metricRows(type) {
  if (type === 'referer')
    return links.map(({ slug }) => ({ name: slug + '.example.invalid', count: 10 }))
  if (type === 'deviceType')
    return [
      { name: '', count: 90 },
      { name: 'mobile', count: 20 },
      { name: 'tablet', count: 10 },
    ]
  if (type === 'os')
    return [
      { name: 'Linux', count: 75 },
      { name: 'Android', count: 45 },
    ]
  if (type === 'language') return [{ name: 'en', count: 120 }]
  return [{ name: 'US', count: 120 }]
}

const originalFetch = window.fetch.bind(window)
window.fetch = async (input, ...args) => {
  const { pathname: path, searchParams } = new URL(input.url || input, location.href)
  if (!path.startsWith('/api/')) return originalFetch(input, ...args)
  if (path === '/api/config')
    return Response.json({ caseSensitive: location.search.includes('caseSensitive=true') })
  if (path === '/api/verify') return Response.json({ isAdmin: true, authMethod: 'site-token' })
  if (path === '/api/link/migration/status') return Response.json({ completed: true })
  if (path === '/api/link/tags') return Response.json([])
  await gate
  if (path === '/api/link/count') return Response.json({ count: 3 })
  if (path === '/api/link/check') {
    const statuses = [200, 404, 0]
    return Response.json({
      results: links.slice(0, 3).map(({ slug, url }, index) => ({
        slug,
        url,
        status: statuses[index],
        ok: index === 0,
        ...(index === 2 ? { skipped: true } : {}),
        duration: 1,
        checkedAt: new Date().toISOString(),
      })),
      list_complete: true,
    })
  }
  if (path === '/api/link/create') {
    window.createdLink = await new Request(input, args[0]).json()
    return Response.json({ link: { ...window.createdLink, id: 'copy' } })
  }
  if (path === '/api/link/list') return Response.json({ links, list_complete: true })
  if (path === '/api/link/search') {
    const query = searchParams.get('q')
    return Response.json(links.filter((link) => link.slug.includes(query)))
  }
  if (path === '/api/link/query') {
    return Response.json(links.find((link) => link.slug === searchParams.get('slug')) ?? null)
  }
  if (path === '/api/stats/counters')
    return Response.json({ data: [{ visits: 120, visitors: 100, referers: 12 }] })
  if (path === '/api/stats/export') {
    window.exportQuery = Object.fromEntries(searchParams)
    return new Response('slug\nitem0', { headers: { 'Content-Type': 'text/csv' } })
  }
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
          .map((type) => [type, metricRows(type)]),
      ),
    })
  }
  if (path === '/api/stats/metrics') {
    await window.metricOptionsGate
    return Response.json({ data: metricRows(searchParams.get('type')) })
  }
  return Response.json([])
}
