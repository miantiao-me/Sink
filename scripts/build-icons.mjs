import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  'google-chrome',
  'chromium',
].filter(Boolean)

function resolveBinary(candidates, errorMessage) {
  for (const candidate of candidates) {
    if (candidate.startsWith('/') && fs.existsSync(candidate)) return candidate
    try {
      const resolved = execFileSync('which', [candidate], { encoding: 'utf8' }).trim()
      if (resolved) return resolved
    } catch {
      // keep searching
    }
  }
  throw new Error(errorMessage)
}

// Sculpted faceted Sink lightning mark (1024x1024 viewBox, explicit absolute M/L/Q/Z paths only).
// Point-symmetric around (512, 512) with subtle precision corner bevels.
const FULL_SILHOUETTE = [
  'M 563 203',
  'Q 577 186 574 209',
  'L 528 484',
  'L 705 484',
  'Q 728 484 714 502',
  'L 461 821',
  'Q 447 838 450 815',
  'L 496 540',
  'L 319 540',
  'Q 296 540 310 522',
  'Z',
].join(' ')

const UPPER_FACET = [
  'M 564 202',
  'Q 577 187 574 208',
  'L 528 484',
  'L 496 540',
  'L 318 540',
  'Q 296 540 310 523',
  'Z',
].join(' ')

const LOWER_FACET = [
  'M 460 822',
  'Q 447 837 450 816',
  'L 496 540',
  'L 528 484',
  'L 706 484',
  'Q 728 484 714 501',
  'Z',
].join(' ')

const CENTER_BRIDGE = 'M 304 540 L 528 484 L 720 484 L 496 540 Z'

function buildBoltMarkup(uid, { monochrome = false } = {}) {
  if (monochrome) {
    return {
      defs: '',
      body: `<path d="${FULL_SILHOUETTE}" fill="#FFFFFF" />`,
    }
  }

  return {
    defs: `
    <clipPath id="clip_${uid}">
      <path d="${FULL_SILHOUETTE}" />
    </clipPath>
    <linearGradient id="up_${uid}" x1="340" y1="210" x2="560" y2="555" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="58%" stop-color="#E6E6EA" />
      <stop offset="100%" stop-color="#A3A3AD" />
    </linearGradient>
    <linearGradient id="lo_${uid}" x1="470" y1="484" x2="640" y2="824" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#D6D6DC" />
      <stop offset="48%" stop-color="#9E9EA8" />
      <stop offset="100%" stop-color="#686873" />
    </linearGradient>
    <linearGradient id="core_${uid}" x1="310" y1="538" x2="714" y2="486" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.12" />
      <stop offset="32%" stop-color="#FFFFFF" stop-opacity="0.92" />
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="1" />
      <stop offset="68%" stop-color="#E4E4E7" stop-opacity="0.88" />
      <stop offset="100%" stop-color="#E4E4E7" stop-opacity="0.08" />
    </linearGradient>
    <linearGradient id="sheen_${uid}" x1="480" y1="198" x2="540" y2="826" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.45" />
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.26" />
    </linearGradient>`,
    body: `
    <g clip-path="url(#clip_${uid})">
      <path d="${LOWER_FACET}" fill="url(#lo_${uid})" />
      <path d="${UPPER_FACET}" fill="url(#up_${uid})" />
      <path d="${CENTER_BRIDGE}" fill="url(#core_${uid})" />
      <path d="${FULL_SILHOUETTE}" fill="url(#sheen_${uid})" />
      <path d="M 528 484 L 496 540" stroke="rgba(255,255,255,0.62)" stroke-width="2.5" stroke-linecap="round" />
    </g>
    <path d="${FULL_SILHOUETTE}" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2" />`,
  }
}

function buildBackgroundSvg(uid, { rounded = false } = {}) {
  const r = rounded ? 230 : 0
  return {
    defs: `
    <clipPath id="bg_clip_${uid}">
      <rect x="0" y="0" width="1024" height="1024" rx="${r}" ry="${r}" />
    </clipPath>
    <linearGradient id="bg_base_${uid}" x1="512" y1="0" x2="512" y2="1024" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1B1B20" />
      <stop offset="44%" stop-color="#0E0E12" />
      <stop offset="100%" stop-color="#060608" />
    </linearGradient>
    <radialGradient id="bg_top_${uid}" cx="460" cy="170" r="680" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.11" />
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.02" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="bg_aura_${uid}" cx="512" cy="540" r="420" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.15" />
      <stop offset="56%" stop-color="#6366F1" stop-opacity="0.035" />
      <stop offset="100%" stop-color="#6366F1" stop-opacity="0" />
    </radialGradient>`,
    body: `
    <rect x="0" y="0" width="1024" height="1024" fill="url(#bg_base_${uid})" />
    <rect x="0" y="0" width="1024" height="1024" fill="url(#bg_top_${uid})" />
    <rect x="0" y="0" width="1024" height="1024" fill="url(#bg_aura_${uid})" />`,
  }
}

function makeComposedIconSvg({ uid, rounded = false, scale = 1.04, withShadow = true }) {
  const bg = buildBackgroundSvg(uid, { rounded })
  const bolt = buildBoltMarkup(uid)
  const transform =
    scale !== 1 ? `transform="translate(512 512) scale(${scale}) translate(-512 -512)"` : ''
  const shadowDef = withShadow
    ? `<filter id="shadow_${uid}" x="140" y="100" width="744" height="860" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feDropShadow dx="0" dy="22" stdDeviation="24" flood-color="#000000" flood-opacity="0.62" />
    </filter>`
    : ''
  const filterAttr = withShadow ? `filter="url(#shadow_${uid})"` : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>${bg.defs}${shadowDef}${bolt.defs}
  </defs>
  <g clip-path="url(#bg_clip_${uid})">${bg.body}
    <g ${transform} ${filterAttr}>${bolt.body}
    </g>
  </g>
</svg>
`
}

function makeBackgroundOnlySvg(uid = 'android_bg') {
  const bg = buildBackgroundSvg(uid, { rounded: false })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>${bg.defs}
  </defs>${bg.body}
</svg>
`
}

function makeForegroundOnlySvg({ uid, scale = 0.86, monochrome = false, withShadow = false }) {
  const bolt = buildBoltMarkup(uid, { monochrome })
  const transform =
    scale !== 1 ? `transform="translate(512 512) scale(${scale}) translate(-512 -512)"` : ''
  const shadowDef = withShadow
    ? `<filter id="shadow_${uid}" x="140" y="100" width="744" height="860" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000000" flood-opacity="0.48" />
    </filter>`
    : ''
  const filterAttr = withShadow ? `filter="url(#shadow_${uid})"` : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>${shadowDef}${bolt.defs}
  </defs>
  <g ${transform} ${filterAttr}>${bolt.body}
  </g>
</svg>
`
}

function rasterize(chromePath, svgContent, outputPath, size, { transparent = false } = {}) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  const tmpHtml = path.join(
    os.tmpdir(),
    `sink-icon-${process.pid}-${size}-${path.basename(outputPath)}.html`,
  )
  const sizedSvg = svgContent.replace(
    'width="1024" height="1024"',
    `width="${size}" height="${size}"`,
  )
  const html = `<!doctype html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:${size}px;height:${size}px;overflow:hidden;background:${transparent ? 'transparent' : '#060608'}}</style></head><body>${sizedSvg}</body></html>`
  fs.writeFileSync(tmpHtml, html)

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=${size},${size}`,
    `--screenshot=${outputPath}`,
  ]
  if (transparent) args.push('--default-background-color=00000000')
  args.push(`file://${tmpHtml}`)

  try {
    execFileSync(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'] })
  } catch (error) {
    const stderr = error?.stderr ? String(error.stderr).trim() : ''
    throw new Error(`Failed to rasterize ${outputPath}${stderr ? `: ${stderr}` : ''}`)
  } finally {
    if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml)
  }
}

function writeFile(relPath, content) {
  const fullPath = path.join(ROOT, relPath)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, content)
}

function copyAsset(srcRel, destRel) {
  const destPath = path.join(ROOT, destRel)
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  fs.copyFileSync(path.join(ROOT, srcRel), destPath)
}

function main() {
  const chromePath = resolveBinary(
    CHROME_CANDIDATES,
    'Google Chrome / Chromium is required to rasterize brand SVGs. Set CHROME_PATH.',
  )
  const magickPath = resolveBinary(
    ['magick'],
    'ImageMagick (`magick`) is required to build favicon.ico and strip iOS icon alpha channels.',
  )

  // Master SVG variants
  const iosFullBleedSvg = makeComposedIconSvg({ uid: 'ios', rounded: false, scale: 1.04 })
  const badgeStandardSvg = makeComposedIconSvg({ uid: 'badge', rounded: true, scale: 1.08 })
  const badgeSmallSvg = makeComposedIconSvg({
    uid: 'badge_sm',
    rounded: true,
    scale: 1.18,
    withShadow: false,
  })
  const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="160 160 704 704" width="1024" height="1024">
  <style>@media (prefers-color-scheme: dark) { svg { color: white } }</style>
  <defs>
    <clipPath id="bolt"><path d="${FULL_SILHOUETTE}"/></clipPath>
    <linearGradient id="upper" x1="340" y1="210" x2="560" y2="555" gradientUnits="userSpaceOnUse">
      <stop stop-color="currentColor"/>
      <stop offset="65%" stop-color="currentColor" stop-opacity=".82"/>
      <stop offset="100%" stop-color="currentColor" stop-opacity=".58"/>
    </linearGradient>
    <linearGradient id="lower" x1="470" y1="484" x2="640" y2="824" gradientUnits="userSpaceOnUse">
      <stop stop-color="currentColor" stop-opacity=".78"/>
      <stop offset="55%" stop-color="currentColor" stop-opacity=".52"/>
      <stop offset="100%" stop-color="currentColor" stop-opacity=".34"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#bolt)">
    <path d="${LOWER_FACET}" fill="url(#lower)"/>
    <path d="${UPPER_FACET}" fill="url(#upper)"/>
    <path d="${CENTER_BRIDGE}" fill="currentColor" fill-opacity=".92"/>
  </g>
</svg>
`
  // Android Adaptive Icon layers (66dp safe zone inside 108dp canvas => ~0.84 scale of 616px bolt)
  const androidFgSvg = makeForegroundOnlySvg({
    uid: 'android_fg',
    scale: 0.84,
    monochrome: false,
    withShadow: true,
  })
  const androidBgSvg = makeBackgroundOnlySvg('android_bg')
  const androidMonoSvg = makeForegroundOnlySvg({
    uid: 'android_mono',
    scale: 0.82,
    monochrome: true,
    withShadow: false,
  })
  const splashSvg = makeForegroundOnlySvg({
    uid: 'splash',
    scale: 1.06,
    monochrome: false,
    withShadow: false,
  })

  // 1. Web & Docs SVG favicons
  writeFile('public/favicon.svg', faviconSvg)
  writeFile('docs/public/favicon.svg', faviconSvg)

  // 2. Web raster icons (copy identical 180px / 192px assets instead of relaunching Chrome)
  const appleTouchPath = path.join(ROOT, 'public/apple-touch-icon.png')
  rasterize(chromePath, iosFullBleedSvg, appleTouchPath, 180)
  execFileSync(magickPath, [appleTouchPath, '-alpha', 'off', appleTouchPath])
  copyAsset('public/apple-touch-icon.png', 'docs/public/apple-touch-icon.png')

  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'public/icon-192.png'), 192, {
    transparent: true,
  })
  copyAsset('public/icon-192.png', 'public/icon.png')
  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'public/icon-512.png'), 512, {
    transparent: true,
  })
  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'public/sink.png'), 180, {
    transparent: true,
  })

  // 3. Browser Extension icons (Chrome MV3 & Firefox MV2)
  rasterize(chromePath, badgeSmallSvg, path.join(ROOT, 'extension/public/icon/16.png'), 16, {
    transparent: true,
  })
  rasterize(chromePath, badgeSmallSvg, path.join(ROOT, 'extension/public/icon/32.png'), 32, {
    transparent: true,
  })
  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'extension/public/icon/48.png'), 48, {
    transparent: true,
  })
  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'extension/public/icon/96.png'), 96, {
    transparent: true,
  })
  rasterize(chromePath, badgeStandardSvg, path.join(ROOT, 'extension/public/icon/128.png'), 128, {
    transparent: true,
  })

  // 4. Multi-resolution favicon.ico (16, 32, 48) for Web & Docs via ImageMagick
  const faviconPng = path.join(os.tmpdir(), `sink-favicon-${process.pid}.png`)
  try {
    const lightFavicon = faviconSvg.replace('<svg ', '<svg style="color:black" ')
    rasterize(chromePath, lightFavicon, faviconPng, 256, { transparent: true })
    execFileSync(magickPath, [
      faviconPng,
      '-define',
      'icon:auto-resize=48,32,16',
      path.join(ROOT, 'public/favicon.ico'),
    ])
  } finally {
    fs.rmSync(faviconPng, { force: true })
  }
  copyAsset('public/favicon.ico', 'docs/public/favicon.ico')

  // 5. Mobile App icons (iOS full-bleed 1024, Android Adaptive FG/BG/Monochrome, Splash)
  const iosIconPath = path.join(ROOT, 'app/assets/images/sink-icon.png')
  rasterize(chromePath, iosFullBleedSvg, iosIconPath, 1024)
  // Ensure iOS App Icon has zero alpha channel (Apple App Store requirement)
  execFileSync(magickPath, [iosIconPath, '-alpha', 'off', iosIconPath])

  rasterize(
    chromePath,
    androidFgSvg,
    path.join(ROOT, 'app/assets/images/android-icon-foreground.png'),
    1024,
    { transparent: true },
  )
  rasterize(
    chromePath,
    androidBgSvg,
    path.join(ROOT, 'app/assets/images/android-icon-background.png'),
    1024,
  )
  rasterize(
    chromePath,
    androidMonoSvg,
    path.join(ROOT, 'app/assets/images/android-icon-monochrome.png'),
    1024,
    { transparent: true },
  )
  rasterize(chromePath, splashSvg, path.join(ROOT, 'app/assets/images/splash-icon.png'), 1024, {
    transparent: true,
  })

  console.log('Generated all Sink platform icon assets successfully.')
}

main()
