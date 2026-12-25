// Run pnpm dev and pnpm build:extension first. Requires agent-browser on PATH.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve, extname } from 'node:path'
import { promisify } from 'node:util'

const root = resolve(import.meta.dirname, '../../extension/.output/chrome-mv3')
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname)
  try {
    assert(path.startsWith(root + '/'))
    const data = await readFile(path)
    res.setHeader('Content-Type', mime[extname(path)] ?? 'application/octet-stream')
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const extension = 'http://127.0.0.1:' + server.address().port
const session = 'sink-layout-' + process.pid
async function browser(...args) {
  const { stdout } = await promisify(execFile)('agent-browser', [
    '--session',
    session,
    '--json',
    ...args,
  ])
  return JSON.parse(stdout).data.result
}

async function check(url, width, selector, count, ready) {
  await browser('set', 'viewport', String(width), '900')
  await browser('open', url)
  const elements = `Array.from(document.querySelectorAll('${selector}')).slice(0,${count})`
  const measure = `(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return ${elements}.map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height].map(Math.round)})})()`
  await browser(
    'wait',
    '--fn',
    `document.querySelector('[data-slot=skeleton]') && ${elements}.length===${count}`,
  )
  const before = await browser('eval', measure)
  await browser('eval', 'window.releaseLayout()')
  await browser('wait', '--fn', ready)
  const after = await browser('eval', measure)
  assert.equal(after.length, count)
  assert(
    before.every(
      (rect, i) => rect[3] > 0 && rect.every((value, j) => Math.abs(value - after[i][j]) <= 1),
    ),
    JSON.stringify({ url, width, before, after }),
  )
  console.log(width, url, after)
}
try {
  await browser('--init-script', resolve(import.meta.dirname, 'fixture.js'), 'open', 'about:blank')
  const cards = '#dashboard-main [data-slot=card]'
  for (const width of [375, 1440]) {
    await check(
      'http://localhost:7465/dashboard/links',
      width,
      cards,
      3,
      "document.body.innerText.includes('item0')",
    )
    await check(
      'http://localhost:7465/dashboard/analysis',
      width,
      cards,
      4,
      `document.body.innerText.includes('120') && !document.querySelector('${cards} [data-slot=skeleton]')`,
    )
    assert.deepEqual(await browser('eval', 'window.metricRequests'), ['/api/stats/metrics/batch'])
  }

  for (const path of ['/dashboard/analysis', '/dashboard/realtime']) {
    await browser('open', 'http://localhost:7465/dashboard/link?slug=item0&range=last-30d')
    await browser('eval', 'window.releaseLayout()')
    await browser(
      'wait',
      '--fn',
      "document.querySelector('#dashboard-main h1')?.textContent.includes('item0')",
    )
    const link = `[data-sidebar=menu-button][href="${path}"]`
    const title = await browser('eval', `document.querySelector('${link}').textContent.trim()`)
    await browser('click', link)
    await browser(
      'wait',
      '--fn',
      `location.pathname === '${path}' && document.querySelector('#dashboard-main h1')?.textContent.trim() === ${JSON.stringify(title)}`,
    )
    console.log('Link details →', path)
  }
  await browser('open', 'http://localhost:7465/dashboard/link')
  await browser('wait', '--url', '**/dashboard/links')

  await check(extension + '/popup.html', 396, 'main', 1, "!!document.querySelector('form input')")
  await check(
    extension + '/sidepanel.html',
    320,
    '.divide-y.border-t > :first-child',
    1,
    "!!document.querySelector('ul.divide-y.border-t > li')",
  )
  await check(
    extension + '/options.html',
    672,
    '[data-slot=card]',
    3,
    "!!document.querySelector('[aria-busy=false]')",
  )
} finally {
  server.close()
  await browser('close')
}
