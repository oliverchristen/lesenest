import { describe, expect, it, vi } from 'vitest'
import { appUrl, canShareApp, shareApp } from './share'

const data = { title: 'Lesenest', text: 'Bücher finden', url: 'https://lesenest.pages.dev/' }

describe('appUrl', () => {
  it('leaves out the page inside the app and index.html', () => {
    expect(appUrl({ origin: 'https://lesenest.pages.dev', pathname: '/' })).toBe('https://lesenest.pages.dev/')
    expect(appUrl({ origin: 'https://x.dev', pathname: '/app/index.html' })).toBe('https://x.dev/app/')
  })
})

describe('canShareApp', () => {
  it('shares hosted apps but not a file opened from disk', () => {
    expect(canShareApp({ protocol: 'https:' })).toBe(true)
    expect(canShareApp({ protocol: 'file:' })).toBe(false)
  })
})

describe('shareApp', () => {
  it('uses the share sheet where there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    expect(await shareApp(data, { share } as unknown as Navigator)).toBe('shared')
    expect(share).toHaveBeenCalledWith(data)
  })

  it('treats a closed share sheet as cancelled, without copying', async () => {
    const writeText = vi.fn()
    const nav = { share: vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' })), clipboard: { writeText } }
    expect(await shareApp(data, nav as unknown as Navigator)).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('copies the link without a share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    expect(await shareApp(data, { clipboard: { writeText } } as unknown as Navigator)).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(data.url)
  })

  it('reports when neither works', async () => {
    const nav = { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } }
    expect(await shareApp(data, nav as unknown as Navigator)).toBe('failed')
  })
})
