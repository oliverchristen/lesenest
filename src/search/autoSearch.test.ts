import { describe, expect, it } from 'vitest'
import { shouldAutoSearch } from './autoSearch'

describe('shouldAutoSearch', () => {
  it('waits for at least three characters', () => {
    expect(shouldAutoSearch('')).toBe(false)
    expect(shouldAutoSearch('  ab ')).toBe(false)
    expect(shouldAutoSearch('Kaf')).toBe(true)
    expect(shouldAutoSearch('1984')).toBe(true)
  })
})
