import { getFormatLocale } from '#shared/config/locales'

describe('format locale', () => {
  it('forces Latin digits for RTL Arabic', () => {
    expect(getFormatLocale('ar-SA')).toBe('ar-SA-u-ca-gregory-nu-latn')
    expect(new Intl.NumberFormat(getFormatLocale('ar-SA')).format(1234)).toBe('1,234')
  })

  it('leaves every other locale unchanged', () => {
    expect(getFormatLocale('en-US')).toBe('en-US')
    expect(getFormatLocale('zh-CN')).toBe('zh-CN')
    expect(getFormatLocale()).toBeUndefined()
  })
})
