import { describe, expect, it } from 'vitest'
import { GUEST_KEY } from '../storage/localStore'
import { INTRO_SEEN_KEY, markIntroSeen, shouldShowIntro } from './firstRun'

function memory(entries: Record<string, string> = {}) {
  const data = new Map(Object.entries(entries))
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('shouldShowIntro', () => {
  it('shows the tour on a first visit only', () => {
    const storage = memory()
    expect(shouldShowIntro(storage)).toBe(true)
    markIntroSeen(storage)
    expect(shouldShowIntro(storage)).toBe(false)
  })

  it('skips the tour for people who already have a library', () => {
    expect(shouldShowIntro(memory({ [GUEST_KEY]: '{}' }))).toBe(false)
  })

  it('stays closed when storage is unavailable or throws', () => {
    expect(shouldShowIntro(null)).toBe(false)
    expect(shouldShowIntro({ getItem: () => { throw new Error('blocked') } })).toBe(false)
    expect(shouldShowIntro(memory({ [INTRO_SEEN_KEY]: '1' }))).toBe(false)
  })
})
