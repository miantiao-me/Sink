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

async function checkDuplicateLink(caseSensitive, customExpiration) {
  await browser('click', '[data-link-actions-trigger]')
  await browser('wait', '[role=menuitem]')
  await browser('find', 'role', 'menuitem', 'click', '--name', '创建副本')
  const slug = 'input[name=slug]'
  await browser('wait', slug)
  const generated = await browser('eval', "document.querySelector('input[name=slug]').value")
  assert(generated && generated !== 'item0')
  assert.equal(
    await browser('eval', "document.querySelector('input[name=password]') === null"),
    true,
  )
  await browser(
    'wait',
    '--fn',
    "document.querySelector('input[name=slug]').closest('[role=dialog]').getAnimations().length === 0",
  )
  await browser('click', 'label[for$="-password-enabled"]')
  await browser('wait', 'input[name=password]')
  assert.equal(await browser('eval', "document.querySelector('input[name=password]').value"), '')
  await browser('focus', '[id$="-password-enabled"]')
  await browser('press', 'Space')
  await browser('fill', slug, caseSensitive ? 'item0' : 'ITEM0')
  await browser('press', 'Tab')
  await browser('wait', '--fn', "document.querySelector('input[name=slug]').ariaInvalid === 'true'")
  const copySlug = caseSensitive ? 'ITEM0' : 'item-copy'
  await browser('fill', slug, copySlug)
  if (customExpiration) {
    await browser('click', '[id$="-expiration"]')
    await browser('wait', '[data-slot=select-content]')
    await browser('find', 'role', 'option', 'click', '--name', '自定义时长')
    await browser('fill', 'input[aria-label="自定义时长"]', '2')
  }
  assert(
    await browser(
      'eval',
      `(() => {
    const form = document.querySelector('input[name=slug]').form
    return form.parentElement.scrollWidth === form.parentElement.clientWidth
  })()`,
    ),
    'The link form must not scroll horizontally',
  )
  const beforeSave = Math.floor(Date.now() / 1000)
  await browser('find', 'role', 'button', 'click', '--name', '保存', '--exact')
  await browser('wait', '--fn', '!!window.createdLink')
  const created = await browser('eval', 'window.createdLink')
  assert.equal(created.slug, copySlug)
  assert.equal(created.url, 'https://example.invalid/0')
  if (customExpiration) {
    assert(
      created.expiration >= beforeSave + 7200 &&
        created.expiration <= Math.floor(Date.now() / 1000) + 7200,
    )
  } else assert.equal(created.expiration, 2_000_000_000)
  assert.equal(created.password, undefined)
  assert.equal(created.id, undefined)
}

async function pickCustomDateRange(dateTrigger) {
  await browser('wait', dateTrigger)
  await browser('click', dateTrigger)
  await browser('wait', '[data-slot=select-content]')
  await browser('find', 'role', 'option', 'click', '--name', '自定义')
  const calendar = '[data-slot=calendar]'
  await browser('wait', calendar)
  await browser('click', `${calendar} .rdp-button_previous`)
  const days = await browser(
    'eval',
    `Array.from(document.querySelectorAll('${calendar} td[data-day]:not([data-outside])')).slice(0, 2).map(cell => cell.dataset.day)`,
  )
  await browser('click', `${calendar} td[data-day="${days[0]}"] button`)
  await browser('wait', `${calendar} td[data-day="${days[0]}"][data-selected=true]`)
  await browser('click', `${calendar} td[data-day="${days[1]}"] button`)
  await browser('wait', '--fn', `!document.querySelector('${calendar}')`)
}
try {
  await browser('--init-script', resolve(import.meta.dirname, 'fixture.js'), 'open', 'about:blank')
  const cards = '#dashboard-main [data-slot=card]'
  for (const [width, caseSensitive] of [
    [375, false],
    [1440, true],
  ]) {
    await check(
      'http://localhost:7465/dashboard/links?caseSensitive=' + caseSensitive,
      width,
      cards,
      3,
      "document.body.innerText.includes('item0')",
    )
    await checkDuplicateLink(caseSensitive, width >= 640)
    await check(
      'http://localhost:7465/dashboard/analysis',
      width,
      cards,
      4,
      `document.body.innerText.includes('120') && !document.querySelector('${cards} [data-slot=skeleton]')`,
    )
    assert.deepEqual(await browser('eval', 'window.metricRequests'), ['/api/stats/metrics/batch'])
    await browser(
      'eval',
      'window.metricOptionsGate = new Promise(resolve => { window.releaseOptions = resolve }); void 0',
    )
    await browser('click', '#dashboard-main button:has(svg.lucide-list-filter)')
    const options = '[role=dialog] [aria-busy=true]:has([data-slot=skeleton])'
    await browser('wait', options)
    const loadingHeight = await browser('eval', `document.querySelector('${options}').offsetHeight`)
    await browser('eval', 'window.releaseOptions()')
    await browser('wait', '[data-slot=checkbox]')
    assert.equal(
      await browser(
        'eval',
        "document.querySelector('[data-slot=checkbox]').closest('[aria-busy]').offsetHeight",
      ),
      loadingHeight,
    )
    await browser('click', '[data-slot=checkbox]')
    await browser('find', 'role', 'button', 'click', '--name', '应用')
    await browser('wait', '--fn', "new URLSearchParams(location.search).get('country') === 'US'")
    await browser('wait', '--fn', "!document.querySelector('[role=dialog]')")
    await browser('eval', "document.querySelector('#dashboard-main').scrollTo(0, 10000)")
    await browser(
      'wait',
      '--fn',
      `document.querySelector('#dashboard-main').scrollTop > 0 &&
        Math.abs(document.querySelector('[aria-label=流量类型]').parentElement.getBoundingClientRect().top -
        document.querySelector('header').getBoundingClientRect().bottom) < 1`,
    )
    if (width >= 640) {
      const opacity = `getComputedStyle(document.querySelector('[aria-label="排除 tablet"]').parentElement).opacity`
      assert.equal(await browser('eval', opacity), '0')
      await browser('hover', 'button[title=tablet]')
      await browser('wait', '--fn', opacity + " === '1'")
      await browser('click', '[aria-label="排除 tablet"]')
      await browser(
        'wait',
        '--fn',
        "new URLSearchParams(location.search).get('excludeDeviceType') === 'tablet'",
      )
      await browser('focus', '[aria-label="仅查看此项 tablet"]')
      await browser('press', 'Enter')
      await browser(
        'wait',
        '--fn',
        "new URLSearchParams(location.search).get('deviceType') === 'tablet' && !location.search.includes('excludeDeviceType')",
      )
      await browser('click', '#dashboard-main button:has(svg.lucide-maximize)')
      await browser('hover', '[role=dialog] button[aria-label="来源: item1.example.invalid"]')
      await browser('click', '[role=dialog] button[aria-label="排除 item1.example.invalid"]')
      await browser(
        'wait',
        '--fn',
        "!document.querySelector('[role=dialog]') && new URLSearchParams(location.search).get('excludeReferer') === 'item1.example.invalid'",
      )
    }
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
    await browser('click', '[aria-label="流量类型"]')
    await browser('wait', '[data-slot=select-content]')
    await browser('find', 'role', 'option', 'click', '--name', '链接预览')
    await browser(
      'wait',
      '--fn',
      "new URLSearchParams(location.search).get('trafficType') === 'preview'",
    )
    console.log('Link details →', path)
  }
  await browser('open', 'http://localhost:7465/dashboard/link')
  await browser('wait', '--url', '**/dashboard/links')
  await browser('open', 'http://localhost:7465/dashboard/login')
  await browser('wait', '--url', '**/dashboard/links')
  console.log('Signed-in login page → /dashboard/links')

  await browser('set', 'viewport', '375', '900')
  await browser('open', 'http://localhost:7465/dashboard/migrate?tab=access-export')
  await browser('eval', 'window.releaseLayout()')
  await browser('wait', '#migrate-access-export')
  await browser(
    'wait',
    '--fn',
    "document.getElementById('migrate-access-export').getBoundingClientRect().bottom <= innerHeight",
  )
  assert(
    await browser(
      'eval',
      `document.getElementById('migrate-access-export').getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom &&
    document.getElementById('migrate-links-import').offsetTop > document.getElementById('migrate-links-export').offsetTop`,
    ),
  )
  await browser('wait', '[aria-labelledby=access-export-slug-label]')
  await browser('click', '[aria-labelledby=access-export-slug-label]')
  const linkOption = (slug) =>
    `Array.from(document.querySelectorAll('[data-slot=sheet-content] button')).some(button => button.textContent === '${slug}' && button.offsetHeight > 0)`
  await browser('wait', '--fn', linkOption('item0'))
  await browser('find', 'role', 'button', 'click', '--name', 'item0', '--exact')
  await browser('fill', '[data-slot=sheet-content] input', 'item11')
  await browser('wait', '--fn', `!(${linkOption('item0')}) && ${linkOption('item11')}`)
  await browser('find', 'role', 'button', 'click', '--name', 'item11', '--exact')
  await browser('press', 'Escape')
  await browser('wait', '--fn', "!document.querySelector('[data-slot=sheet-content]')")
  await pickCustomDateRange('#access-export-date-range')
  await browser('click', '#dashboard-main button[type=submit]')
  await browser('wait', '--fn', '!!window.exportQuery')
  const exported = await browser('eval', 'window.exportQuery')
  assert.equal(exported.trafficType, 'regular')
  assert.equal(exported.slug, 'item0,item11')
  assert(Number(exported.endAt) - Number(exported.startAt) >= 47 * 3600)
  await browser('set', 'viewport', '1440', '900')
  await browser(
    'wait',
    '--fn',
    `document.getElementById('migrate-links-import').offsetLeft > document.getElementById('migrate-links-export').offsetLeft`,
  )
  assert(
    await browser(
      'eval',
      `['migrate-links-export', 'migrate-backup'].every(id => {
    const card = document.getElementById(id)
    return Array.from(card.querySelectorAll('button')).every(button => button.offsetWidth < card.clientWidth / 2)
  })`,
    ),
  )
  await browser('set', 'viewport', '375', '900')
  console.log('Responsive migration cards and filtered access data export')

  await browser('open', 'http://localhost:7465/dashboard/analysis?slugs=item0&slugs=item1')
  await browser('eval', 'window.releaseLayout()')
  await pickCustomDateRange('header [data-slot=select-trigger]')
  const rangeSearch = `new URLSearchParams(location.search)`
  await browser(
    'wait',
    '--fn',
    `Number(${rangeSearch}.get('to')) > Number(${rangeSearch}.get('from'))`,
  )
  assert.deepEqual(await browser('eval', `${rangeSearch}.getAll('slugs')`), ['item0', 'item1'])
  await browser('reload')
  await browser('eval', 'window.releaseLayout()')
  await browser(
    'wait',
    '--fn',
    "document.querySelector('header [data-slot=select-trigger]')?.textContent.includes(' - ')",
  )
  console.log('Analysis custom date range survives reload')

  await browser('open', 'http://localhost:7465/dashboard/check')
  await browser('eval', 'window.releaseLayout()')
  await browser(
    'wait',
    '--fn',
    "Array.from(document.querySelectorAll('#dashboard-main button')).some(button => button.textContent.trim() === '开始检测' && !button.disabled)",
  )
  await browser('click', '#dashboard-main button[type=submit]:enabled')
  await browser('wait', '--fn', "!!document.querySelector('tbody')?.textContent.includes('item1')")
  assert.equal(
    await browser('eval', "document.querySelector('tbody').textContent.includes('item2')"),
    false,
  )
  await browser('find', 'role', 'tab', 'click', '--name', '未检测 (1)', '--exact')
  await browser('wait', '--fn', "!!document.querySelector('tbody')?.textContent.includes('item2')")
  assert(
    await browser(
      'eval',
      `(() => {
    const table = document.querySelector('[data-slot=table-container]')
    return table.scrollWidth === table.clientWidth && table.querySelectorAll('tbody a').length === 2
  })()`,
    ),
  )
  console.log('Blocked link checks are listed as skipped')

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
