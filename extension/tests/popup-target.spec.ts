import { afterEach, expect, it, vi } from 'vite-plus/test'

import { openShortenPopup, readPopupTarget, registerPopupTargets } from '~/lib/popup-target'

function setup(version: number) {
  vi.useFakeTimers()
  const openPopup = vi.fn().mockResolvedValue(undefined)
  const create = vi.fn()
  let receive: (message: unknown, sender: unknown, respond: (value: unknown) => void) => void
  vi.stubGlobal('window', { location: { hash: '' } })
  vi.stubGlobal('browser', {
    runtime: {
      getManifest: () => ({ manifest_version: version }),
      getURL: (path: string) => path,
      onMessage: {
        addListener: (listener: typeof receive) => {
          receive = listener
        },
      },
      sendMessage: (message: unknown) => new Promise((resolve) => receive(message, {}, resolve)),
    },
    tabs: { query: async () => [{ id: 1, url: 'https://page.example/', title: 'Page' }] },
    windows: { create },
    [version === 2 ? 'browserAction' : 'action']: { openPopup },
  })
  registerPopupTargets()
  return { openPopup, create }
}

afterEach(() => {
  vi.runAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it.each([2, 3])(
  'uses the clicked URL once, then returns to the current tab on MV%i',
  async (version) => {
    const { openPopup, create } = setup(version)
    await openShortenPopup(1, 'https://target.example/')
    expect(openPopup).toHaveBeenCalledOnce()
    expect(create).not.toHaveBeenCalled()
    expect(await readPopupTarget()).toEqual({ url: 'https://target.example/' })
    expect(await readPopupTarget()).toEqual({ url: 'https://page.example/', title: 'Page' })
  },
)

it('keeps fallback targets private and scoped to their original tab', async () => {
  const { openPopup, create } = setup(3)
  openPopup.mockRejectedValueOnce(new Error('Unavailable'))
  await openShortenPopup(42, 'https://target.example/private')
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ url: '/popup.html#42' }))
  expect((await readPopupTarget()).url).toBe('https://page.example/')
  window.location.hash = '#42'
  expect((await readPopupTarget()).url).toBe('https://target.example/private')
})

it('does not reuse a dismissed request', async () => {
  setup(3)
  await openShortenPopup(1, 'https://old.example/')
  vi.advanceTimersByTime(11000)
  expect((await readPopupTarget()).url).toBe('https://page.example/')
})
