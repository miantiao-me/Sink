import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
} from 'fumadocs-ui/layouts/notebook/page'
import defaultMdxComponents from 'fumadocs-ui/mdx'
import { Blocks, Link2, Rocket, SlidersHorizontal } from 'lucide-react'
import { use } from 'react'

import { baseOptions } from '@/lib/layout.shared'
import { GITHUB_REPO_URL } from '@/lib/seo'
import { docsClient, source } from '@/lib/source'

const mdxComponents = {
  ...defaultMdxComponents,
  RocketIcon: () => <Rocket className="size-4" aria-hidden="true" />,
  LinkIcon: () => <Link2 className="size-4" aria-hidden="true" />,
  SlidersIcon: () => <SlidersHorizontal className="size-4" aria-hidden="true" />,
  BlocksIcon: () => <Blocks className="size-4" aria-hidden="true" />,
}

export interface DocsPageViewProps {
  locale: string
  slugs: string[]
}

export function DocsNotFoundView({ locale }: { locale: string }) {
  const tree = source.getPageTree(locale)
  const isChinese = locale === 'zh-CN'

  return (
    <DocsLayout tree={tree} {...baseOptions(locale)}>
      <DocsPage>
        <DocsTitle>{isChinese ? '页面未找到' : 'Page Not Found'}</DocsTitle>
        <DocsDescription>
          {isChinese
            ? '请检查链接地址或从左侧导航栏选择文档。'
            : 'Check the URL or choose a page from the sidebar.'}
        </DocsDescription>
      </DocsPage>
    </DocsLayout>
  )
}

export function DocsPageView({ locale, slugs }: DocsPageViewProps) {
  const page = source.getPage(slugs, locale)
  const content = page && docsClient.getPage(page.path)
  const tree = source.getPageTree(locale)
  const isHome = slugs.length === 0

  if (!page || !content) {
    return <DocsNotFoundView locale={locale} />
  }

  const { body: MDXContent, toc } = use(content.load())
  const filePath = page.path

  return (
    <DocsLayout tree={tree} {...baseOptions(locale)}>
      <DocsPage toc={isHome ? [] : toc}>
        <DocsTitle className="tracking-tight">{page.data.title}</DocsTitle>
        <DocsDescription>{page.data.description}</DocsDescription>
        <DocsBody>
          <MDXContent components={mdxComponents} />
        </DocsBody>
        {!isHome ? (
          <div className="pt-4">
            <EditOnGitHub href={`${GITHUB_REPO_URL}/edit/master/docs/content/docs/${filePath}`} />
          </div>
        ) : null}
      </DocsPage>
    </DocsLayout>
  )
}
