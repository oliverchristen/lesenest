import { describe, expect, it } from 'vitest'
import { aiCacheFresh } from './useSuggestions'

describe('aiCacheFresh', () => {
  const now = Date.parse('2026-12-13T10:00:00Z')
  const base = { day: '2026-12-13', uiLanguage: 'de', items: [] }

  it('keeps a round for the day and language', () => {
    expect(aiCacheFresh(base, '2026-12-13', 'de', now)).toBe(true)
    expect(aiCacheFresh(base, '2026-12-14', 'de', now)).toBe(false)
    expect(aiCacheFresh(base, '2026-12-13', 'fr', now)).toBe(false)
    expect(aiCacheFresh(null, '2026-12-13', 'de', now)).toBe(false)
  })

  it('does not ask again the same day after the limit', () => {
    expect(aiCacheFresh({ ...base, failed: 'limit', failedAt: now - 5 * 3600_000 }, '2026-12-13', 'de', now)).toBe(true)
  })

  it('tries again an hour after an error', () => {
    expect(aiCacheFresh({ ...base, failed: 'error', failedAt: now - 10 * 60_000 }, '2026-12-13', 'de', now)).toBe(true)
    expect(aiCacheFresh({ ...base, failed: 'error', failedAt: now - 61 * 60_000 }, '2026-12-13', 'de', now)).toBe(false)
  })
})
