import { defineI18n } from 'fumadocs-core/i18n'
import { defineI18nUI } from 'fumadocs-ui/i18n'

export const i18n = defineI18n({
  defaultLanguage: 'en',
  languages: ['en', 'zh-CN'],
  hideLocale: 'default-locale',
  parser: 'dot',
})

export const i18nUI = defineI18nUI(i18n, {
  'en': {
    displayName: 'English',
  },
  'zh-CN': {
    displayName: '简体中文',
    search: '搜索文档',
    searchNoResult: '没有找到相关结果',
    toc: '本页目录',
    tocNoHeadings: '无标题',
    lastUpdate: '最后更新于',
    chooseLanguage: '切换语言',
    nextPage: '下一页',
    previousPage: '上一页',
    chooseTheme: '外观主题',
    editOnGithub: '在 GitHub 上编辑此页',
  },
})
