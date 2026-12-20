import type { VirtualFile } from 'fumadocs-core/source'
import { loader } from 'fumadocs-core/source'
import { defineDocs } from 'fumadocs-mdx/macro'
import { i18n } from './i18n'

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: false,
  },
})

const CONTENT_PREFIX = '../../content/docs/'

const metaModules = import.meta.glob<Record<string, unknown>>(
  '../../content/docs/**/meta*.json',
  { eager: true, import: 'default' },
)

const mdxPathKeys = Object.keys(
  import.meta.glob('../../content/docs/**/*.mdx', { query: '?url' }),
)

type DocsSource = ReturnType<typeof docs.toFumadocsSource>

function buildIsomorphicSource(): DocsSource {
  const serverSource = docs.toFumadocsSource()
  if (serverSource.files.length > 0)
    return serverSource

  // In browser bundles, fumadocs-mdx macro leaves `toFumadocsSource()` empty
  // while still bundling every page in `docs.getPage(path)`. Rebuild the virtual
  // file list from those compiled pages + meta.json so dev and pure static exports
  // navigate client-side without needing a server runtime.
  const files: VirtualFile[] = []

  for (const rawPath of mdxPathKeys) {
    const path = rawPath.slice(CONTENT_PREFIX.length)
    const entry = docs.getPage(path)
    if (entry) {
      files.push({
        type: 'page',
        path,
        data: entry as unknown as Record<string, unknown>,
      })
    }
  }

  for (const [rawPath, data] of Object.entries(metaModules)) {
    const path = rawPath.slice(CONTENT_PREFIX.length)
    files.push({
      type: 'meta',
      path,
      data,
    })
  }

  return { files } as unknown as DocsSource
}

export const source = loader(buildIsomorphicSource(), {
  baseUrl: '/',
  i18n,
})
