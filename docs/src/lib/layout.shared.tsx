import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'

import { GITHUB_REPO_URL } from '@/lib/seo'

import { SinkLogo } from '../../../src/components/SinkLogo'

export function baseOptions(locale: string): BaseLayoutProps {
  const isChinese = locale === 'zh-CN'
  const prefix = isChinese ? '/zh-CN' : ''

  return {
    nav: {
      title: (
        <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
          <SinkLogo size={22} />
          <span>{isChinese ? 'Sink 文档' : 'Sink Docs'}</span>
        </span>
      ),
      url: prefix || '/',
    },
    githubUrl: GITHUB_REPO_URL,
    links: [
      {
        text: isChinese ? '官网' : 'Website',
        url: 'https://sink.cool',
        external: true,
      },
      {
        text: isChinese ? '在线演示' : 'Demo',
        url: 'https://sink.cool/dashboard',
        external: true,
      },
      {
        text: isChinese ? 'API 参考' : 'API Reference',
        url: 'https://sink.cool/_docs/scalar',
        external: true,
      },
    ],
  }
}
