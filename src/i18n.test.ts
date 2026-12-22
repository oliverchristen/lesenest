// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('page language', () => {
  beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
    document.documentElement.lang = 'de'
  })
  afterEach(() => localStorage.clear())

  it('is the saved language from the start', async () => {
    localStorage.setItem('my-library/ui-language', 'fr')
    await import('./i18n')
    expect(document.documentElement.lang).toBe('fr')
  })

  it('follows a language change', async () => {
    const { default: i18n } = await import('./i18n')
    await i18n.changeLanguage('it')
    expect(document.documentElement.lang).toBe('it')
  })
})
