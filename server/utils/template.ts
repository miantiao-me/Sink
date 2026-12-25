import { escape } from 'es-toolkit/string'
import { parseURL } from 'ufo'

import { getLocaleDirection } from '#shared/config/locales'
import type { Link } from '#shared/schemas/link'

import { REDIRECT_TRANSLATIONS, type RedirectLocale } from './redirect-i18n'

const CLOAKING_IFRAME_SANDBOX = [
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-top-navigation-by-user-activation',
  'allow-downloads',
  'allow-modals',
].join(' ')

// Mirrors Sink's Bklit UI / DESIGN.md neutral surface tokens in standalone redirect pages.
const SHARED_GATE_STYLES = `
      :root{
        color-scheme:light dark;
        --bg:#ffffff;--fg:#262626;--card:#ffffff;--muted:#f5f5f5;--muted-fg:#6b6b6b;
        --primary:#262626;--primary-fg:#fafafa;--border:rgba(0,0,0,.08);--input:rgba(0,0,0,.1);
        --ring:#a3a3a3;--destructive:#ef4444;--destructive-fg:#b91c1c;--radius:10px
      }
      @media(prefers-color-scheme:dark){
        :root{
          --bg:#0f0f0f;--fg:#f5f5f5;--card:#141414;--muted:rgba(255,255,255,.04);--muted-fg:#999999;
          --primary:#f5f5f5;--primary-fg:#262626;--border:rgba(255,255,255,.06);--input:rgba(255,255,255,.08);
          --ring:#737373;--destructive:#f87171;--destructive-fg:#f87171
        }
      }
      *{margin:0;padding:0;box-sizing:border-box}
      body{font-family:'Inter',ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;min-height:100svh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--fg);-webkit-font-smoothing:antialiased}
      .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:1.5rem;width:100%;max-width:380px;margin:1rem}
      h1{font-size:1.125rem;font-weight:600;letter-spacing:-.02em;line-height:1.35}
      .error{color:var(--destructive-fg);font-size:.8125rem;margin-top:.75rem;font-weight:500}
      label{display:block;font-size:.8125rem;font-weight:500;margin-bottom:.375rem;color:var(--fg)}
      input[type=password]{width:100%;height:2.25rem;padding:0 .75rem;background:transparent;border:1px solid var(--input);border-radius:calc(var(--radius) - 2px);font-size:.875rem;color:var(--fg);margin-bottom:1rem;transition:border-color .15s ease}
      input[type=password]:focus-visible{border-color:var(--ring);outline:2px solid var(--ring);outline-offset:1px}
      input[type=password]::placeholder{color:var(--muted-fg)}
      .btn{display:inline-flex;align-items:center;justify-content:center;width:100%;height:2.25rem;padding:0 .875rem;border-radius:calc(var(--radius) - 2px);font-size:.875rem;font-weight:500;cursor:pointer;text-align:center;text-decoration:none;border:1px solid transparent;transition:opacity .15s ease,background-color .15s ease}
      .btn:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
      .btn-primary{background:var(--primary);color:var(--primary-fg)}
      .btn-primary:hover{opacity:.9}
      .btn-outline{border-color:var(--border);background:transparent;color:var(--fg)}
      .btn-outline:hover{background:var(--muted)}
`

function resolveAssetUrl(asset: string | undefined, baseUrl: string) {
  return asset?.startsWith('/') ? `${baseUrl}${asset}` : asset
}

function buildFaviconTag(favicon?: string) {
  return favicon ? `\n    <link rel="icon" href="${escape(favicon)}">` : ''
}

function buildMetaTags(link: Link, baseUrl: string, options: { disableOg?: boolean } = {}) {
  const { host: hostname } = parseURL(link.url)
  const title = link.title || hostname || 'Link'
  const faviconUrl = resolveAssetUrl(link.favicon, baseUrl)

  if (options.disableOg) {
    const tags =
      [
        '<meta name="robots" content="noindex, nofollow">',
        link.description ? `<meta name="description" content="${escape(link.description)}">` : '',
      ]
        .filter(Boolean)
        .join('\n    ') + buildFaviconTag(faviconUrl)
    return { title, tags }
  }

  const imageUrl = resolveAssetUrl(link.image, baseUrl)
  const twitterCard = imageUrl ? 'summary_large_image' : 'summary'

  const tags =
    [
      link.description ? `<meta name="description" content="${escape(link.description)}">` : '',
      `<meta property="og:type" content="website">`,
      `<meta property="og:url" content="${escape(baseUrl)}/${escape(link.slug)}">`,
      `<meta property="og:title" content="${escape(title)}">`,
      link.description
        ? `<meta property="og:description" content="${escape(link.description)}">`
        : '',
      imageUrl ? `<meta property="og:image" content="${escape(imageUrl)}">` : '',
      `<meta name="twitter:card" content="${twitterCard}">`,
      `<meta name="twitter:title" content="${escape(title)}">`,
      link.description
        ? `<meta name="twitter:description" content="${escape(link.description)}">`
        : '',
      imageUrl ? `<meta name="twitter:image" content="${escape(imageUrl)}">` : '',
    ]
      .filter(Boolean)
      .join('\n    ') + buildFaviconTag(faviconUrl)

  return { title, tags }
}

export function generateCloakingHtml(
  link: Link,
  targetUrl: string,
  baseUrl: string,
  options: { disableOg?: boolean } = {},
): string {
  const { title, tags } = buildMetaTags(link, baseUrl, options)

  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escape(title)}</title>
    ${tags}
</head>
<body style="margin:0;overflow:hidden">
    <iframe src="${escape(targetUrl)}" style="width:100%;height:100%;width:100vw;height:100vh;border:none" sandbox="${CLOAKING_IFRAME_SANDBOX}" allowfullscreen referrerpolicy="no-referrer"></iframe>
    <noscript><meta http-equiv="refresh" content="0;url=${escape(targetUrl)}"></noscript>
</body>
</html>`
}

interface PasswordHtmlOptions {
  hasError?: boolean
  locale?: RedirectLocale
  favicon?: string
}

export function generatePasswordHtml(slug: string, options: PasswordHtmlOptions = {}): string {
  const { hasError = false, locale = 'en-US', favicon } = options
  const t = REDIRECT_TRANSLATIONS[locale]
  return `<!DOCTYPE html>
<html lang="${escape(locale)}" dir="${getLocaleDirection(locale)}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta name="robots" content="noindex">
    <title>${escape(t.passwordTitle)}</title>${buildFaviconTag(favicon)}
    <style>${SHARED_GATE_STYLES}
      .header{margin-bottom:1.25rem}
    </style>
</head>
<body>
    <main class="card">
        <div class="header">
            <h1>${escape(t.passwordTitle)}</h1>${hasError ? `\n            <p id="password-error" class="error" role="alert">${escape(t.passwordError)}</p>` : ''}
        </div>
        <form method="POST" action="/${escape(slug)}">
            <label for="password">${escape(t.passwordLabel)}</label>
            <input type="password" id="password" name="password" autocomplete="current-password" required autofocus placeholder="${escape(t.passwordPlaceholder)}"${hasError ? ' aria-invalid="true" aria-describedby="password-error"' : ''}>
            <button type="submit" class="btn btn-primary">${escape(t.continue)}</button>
        </form>
    </main>
</body>
</html>`
}

interface UnsafeWarningHtmlOptions {
  password?: string
  locale?: RedirectLocale
  favicon?: string
}

export function generateUnsafeWarningHtml(
  slug: string,
  targetUrl: string,
  options: UnsafeWarningHtmlOptions = {},
): string {
  const { password, locale = 'en-US', favicon } = options
  const t = REDIRECT_TRANSLATIONS[locale]
  return `<!DOCTYPE html>
<html lang="${escape(locale)}" dir="${getLocaleDirection(locale)}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta name="robots" content="noindex">
    <title>${escape(t.unsafeTitle)}</title>${buildFaviconTag(favicon)}
    <style>${SHARED_GATE_STYLES}
      .card{max-width:420px}
      .warning{display:flex;align-items:center;gap:.5rem;margin-bottom:.75rem}
      .warning svg{width:1.125rem;height:1.125rem;color:var(--destructive);flex-shrink:0}
      h1{color:var(--destructive-fg)}
      .desc{font-size:.875rem;color:var(--muted-fg);margin-bottom:1rem;line-height:1.5}
      .url{font-size:.8125rem;color:var(--muted-fg);background:var(--muted);border:1px solid var(--border);border-radius:calc(var(--radius) - 2px);padding:.5rem .75rem;word-break:break-all;margin-bottom:1.25rem;font-family:'Geist Mono',ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}
      .actions{display:flex;gap:.5rem}
      .actions>*{flex:1}
    </style>
</head>
<body>
    <main class="card">
        <div class="warning">
            <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>
            <h1>${escape(t.unsafeTitle)}</h1>
        </div>
        <p class="desc">${escape(t.unsafeDesc)}</p>
        <div class="url" dir="ltr">${escape(targetUrl)}</div>
        <div class="actions">
            <a href="javascript:history.back()" class="btn btn-outline">${escape(t.goBack)}</a>
            <form method="POST" action="/${escape(slug)}" style="display:flex">
                <input type="hidden" name="confirm" value="true">${password ? `\n                <input type="hidden" name="password" value="${escape(password)}">` : ''}
                <button type="submit" class="btn btn-primary">${escape(t.continue)}</button>
            </form>
        </div>
    </main>
</body>
</html>`
}

export function generateNoOgHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="robots" content="noindex, nofollow">
</head>
<body></body>
</html>`
}

export function generateOgHtml(link: Link, targetUrl: string, baseUrl: string): string {
  const { title, tags } = buildMetaTags(link, baseUrl)

  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${escape(title)}</title>
    ${tags}
    <meta http-equiv="refresh" content="1;url=${escape(targetUrl)}">
</head>
<body>
    <p>Redirecting to <a href="${escape(targetUrl)}" rel="nofollow">${escape(targetUrl)}</a>...</p>
</body>
</html>`
}
