import { describe, expect, it } from 'vitest'
import { shouldAutoSearch } from './autoSearch'

describe('shouldAutoSearch', () => {
  it('waits for at least three letters', () => {
    expect(shouldAutoSearch('')).toBe(false)
    expect(shouldAutoSearch('  ab ')).toBe(false)
    expect(shouldAutoSearch('Kaf')).toBe(true)
    expect(shouldAutoSearch('Momo')).toBe(true)
  })

  it('waits until a typed ISBN is complete', () => {
    expect(shouldAutoSearch('978-3-16')).toBe(false)
    expect(shouldAutoSearch('978316148410')).toBe(false)
    expect(shouldAutoSearch('978-3-16-148410-0')).toBe(true)
    expect(shouldAutoSearch('3-16-148410-X')).toBe(true)
    expect(shouldAutoSearch('3-16-14841')).toBe(false)
    expect(shouldAutoSearch('0-306-40615-2')).toBe(true)
  })

  it('searches for text with numbers in it', () => {
    expect(shouldAutoSearch('1984')).toBe(false)
    expect(shouldAutoSearch('Orwell 1984')).toBe(true)
  })
})
