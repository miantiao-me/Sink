import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'

export function baseOptions(locale: string): BaseLayoutProps {
  const isChinese = locale === 'zh-CN'
  const prefix = isChinese ? '/zh-CN' : ''

  return {
    nav: {
      title: isChinese ? 'Sink 文档' : 'Sink Documentation',
      url: prefix || '/',
    },
    githubUrl: 'https://github.com/miantiao-me/Sink',
    links: [
      {
        text: isChinese ? '指南' : 'Guide',
        url: `${prefix}/guide/getting-started`,
      },
      {
        text: isChinese ? '部署' : 'Deployment',
        url: `${prefix}/deployment/workers`,
      },
      {
        text: isChinese ? 'API' : 'API',
        url: `${prefix}/api`,
      },
      {
        text: isChinese ? '官网' : 'Website',
        url: 'https://sink.cool',
        external: true,
      },
    ],
  }
}
