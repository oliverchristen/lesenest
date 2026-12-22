import { describe, expect, it } from 'vitest'
import { FRESH, MAX_DECLINES, OFFER_FROM, addDays, declineInstall, hasBrokenApps, installWay, loadInstallMemory, offerInstall, saveInstallMemory } from './install'

const DAY = '2026-12-13'
const env = { standalone: false, mobile: true, apple: false, canPrompt: false, brokenApps: false }

describe('installWay', () => {
  it('uses the browser dialog where there is one, the Safari steps on iPhone', () => {
    expect(installWay({ ...env, canPrompt: true })).toBe('prompt')
    expect(installWay({ ...env, apple: true })).toBe('ios')
  })

  it('shows the shortcut where the installed app crashes, and waits until that is known', () => {
    expect(installWay({ ...env, canPrompt: true, brokenApps: true })).toBe('shortcut')
    expect(installWay({ ...env, canPrompt: true, brokenApps: null })).toBeNull()
  })

  it('stays away when installed, on a computer or where there is no way to install', () => {
    expect(installWay({ ...env, canPrompt: true, standalone: true })).toBeNull()
    expect(installWay({ ...env, canPrompt: true, mobile: false })).toBeNull()
    expect(installWay(env)).toBeNull()
  })
})

describe('hasBrokenApps', () => {
  const agent = (platformVersion: string, platform = 'Android', brand = 'Google Chrome') => ({
    platform,
    brands: [{ brand: 'Not)A;Brand' }, { brand }],
    getHighEntropyValues: () => Promise.resolve({ platformVersion }),
  })

  it('is true for Chrome on Android 8 and older only', async () => {
    expect(await hasBrokenApps(agent('8.1.0'))).toBe(true)
    expect(await hasBrokenApps(agent('7.0'))).toBe(true)
    expect(await hasBrokenApps(agent('9'))).toBe(false)
    expect(await hasBrokenApps(agent('16.0.0'))).toBe(false)
    expect(await hasBrokenApps(agent('8.1.0', 'Android', 'Samsung Internet'))).toBe(false)
    expect(await hasBrokenApps(agent('6.8.0', 'Linux'))).toBe(false)
  })

  it('is false when the browser does not tell', async () => {
    expect(await hasBrokenApps(undefined)).toBe(false)
    expect(await hasBrokenApps(agent(''))).toBe(false)
    expect(await hasBrokenApps({ ...agent('8.1.0'), getHighEntropyValues: () => Promise.reject(new Error('denied')) })).toBe(false)
  })
})

describe('offerInstall', () => {
  it('waits for a few books', () => {
    expect(offerInstall(OFFER_FROM - 1, FRESH, DAY)).toBe(false)
    expect(offerInstall(OFFER_FROM, FRESH, DAY)).toBe(true)
  })

  it('rests two weeks after «Later»', () => {
    const later = declineInstall(FRESH, DAY)
    expect(later).toEqual({ declines: 1, restUntil: '2026-12-27', installed: false, shortcut: false })
    expect(offerInstall(10, later, '2026-12-26')).toBe(false)
    expect(offerInstall(10, later, '2026-12-27')).toBe(true)
  })

  it('never comes back after two «Later» or once installed', () => {
    const twice = declineInstall(declineInstall(FRESH, DAY), '2026-12-27')
    expect(twice.declines).toBe(MAX_DECLINES)
    expect(offerInstall(10, twice, '2027-06-01')).toBe(false)
    expect(offerInstall(10, { ...FRESH, installed: true }, DAY)).toBe(false)
  })

  it('offers the shortcut even after an install that never started, but only until it is added', () => {
    expect(offerInstall(10, { ...FRESH, installed: true }, DAY, 'shortcut')).toBe(true)
    expect(offerInstall(10, { ...FRESH, shortcut: true }, DAY, 'shortcut')).toBe(false)
  })
})

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08')
  })
})

describe('install memory', () => {
  it('is kept and read back, and starts fresh when unreadable', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    saveInstallMemory({ declines: 1, restUntil: '2026-12-27', installed: false, shortcut: true }, storage)
    expect(loadInstallMemory(storage)).toEqual({ declines: 1, restUntil: '2026-12-27', installed: false, shortcut: true })
    store.set('lesenest/install-offer', '{oops')
    expect(loadInstallMemory(storage)).toEqual(FRESH)
  })
})
