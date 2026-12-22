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
        text: isChinese ? '快速开始' : 'Quick Start',
        url: `${prefix}/deployment/workers`,
      },
      {
        text: isChinese ? '配置' : 'Configuration',
        url: `${prefix}/configuration`,
      },
      {
        text: 'API',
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
