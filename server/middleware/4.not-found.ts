import dashboardPagePaths from '#dashboard-pages'

// Every document request gets the SPA shell, so without this check an unknown path answers 200
// with the app's not-found page. Only applies once the dashboard has its own host, because then
// each host serves a known set of pages. Assets, `/api/**` and `/_*` paths are left alone.
export default eventHandler((event) => {
  const surface = event.context.hostSurface
  if (surface !== 'dashboard' && surface !== 'links')
    return

  const pathname = getRequestURL(event).pathname.replace(/(.)\/$/, '$1')
  if (pathname.startsWith('/api/') || pathname.startsWith('/_') || /\.\w+$/.test(pathname))
    return

  const pages = surface === 'dashboard' ? ['/', ...dashboardPagePaths] : ['/']
  if (!pages.includes(pathname))
    throw createError({ status: 404, statusText: 'Not found' })
})
