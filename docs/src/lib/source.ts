import type { VirtualFile } from 'fumadocs-core/source'
import { loader } from 'fumadocs-core/source'
import { defineDocs } from 'fumadocs-mdx/macro'

import { i18n } from './i18n'

export const docs = defineDocs({
  dir: 'content/docs',
})

export const docsClient = docs.client()

const CONTENT_PREFIX = '../../content/docs/'

const metaModules = import.meta.glob<Record<string, unknown>>('../../content/docs/**/meta*.json', {
  eager: true,
  import: 'default',
})

const pageFrontmatter = import.meta.glob<Record<string, unknown>>('../../content/docs/**/*.mdx', {
  eager: true,
  import: 'frontmatter',
  query: { only: 'frontmatter' },
})

type DocsSource = ReturnType<typeof docs.toFumadocsSource>

function buildIsomorphicSource(): DocsSource {
  const serverSource = docs.toFumadocsSource()
  if (serverSource.files.length > 0) return serverSource

  // Static client navigation needs the entire page tree while only loading the active MDX body.
  const files: VirtualFile[] = []

  for (const [rawPath, data] of Object.entries(pageFrontmatter)) {
    files.push({ type: 'page', path: rawPath.slice(CONTENT_PREFIX.length), data })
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

export function preloadDocsPage(locale: string, slugs: string[]) {
  const page = source.getPage(slugs, locale)
  if (page) return docsClient.getPage(page.path)?.preload()
}
