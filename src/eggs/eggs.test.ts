import { describe, expect, it } from 'vitest'
import { bookBirthday, countTaps, dominoDuration, dominoLean, isAprilFools, searchEgg } from './eggs'

describe('isAprilFools', () => {
  it('is true only on 1 April', () => {
    expect(isAprilFools(new Date(2027, 3, 1, 9))).toBe(true)
    expect(isAprilFools(new Date(2027, 3, 2, 9))).toBe(false)
    expect(isAprilFools(new Date(2027, 2, 1, 9))).toBe(false)
  })
})

describe('bookBirthday', () => {
  it('counts the years on the day the book moved in', () => {
    expect(bookBirthday(new Date(2025, 5, 14, 18).toISOString(), new Date(2027, 5, 14, 8))).toBe(2)
  })
  it('is null on other days and in the first year', () => {
    expect(bookBirthday(new Date(2026, 5, 14).toISOString(), new Date(2027, 5, 15))).toBeNull()
    expect(bookBirthday(new Date(2026, 5, 14).toISOString(), new Date(2026, 5, 14))).toBeNull()
    expect(bookBirthday('not a date', new Date(2026, 5, 14))).toBeNull()
  })
  it('moves 29 February to 28 February in other years', () => {
    expect(bookBirthday(new Date(2028, 1, 29, 12).toISOString(), new Date(2029, 1, 28, 12))).toBe(1)
    expect(bookBirthday(new Date(2028, 1, 29, 12).toISOString(), new Date(2032, 1, 29, 12))).toBe(4)
  })
})

describe('searchEgg', () => {
  it('finds the hidden words, whatever the case', () => {
    expect(searchEgg(' Lesenest ')).toBe('lesenest')
    expect(searchEgg('FONDUE!')).toBe('fondue')
    expect(searchEgg('Fondue-Rezepte')).toBeNull()
    expect(searchEgg('Harry Potter')).toBeNull()
  })
})

describe('countTaps', () => {
  it('fires on the fifth quick tap and starts over', () => {
    let taps: number[] = []
    for (let i = 0; i < 4; i += 1) {
      const r = countTaps(taps, i * 300)
      expect(r.fired).toBe(false)
      taps = r.taps
    }
    expect(countTaps(taps, 1200)).toEqual({ taps: [], fired: true })
  })
  it('forgets slow taps', () => {
    expect(countTaps([0, 100, 200, 300], 5000).fired).toBe(false)
  })
})

describe('dominoLean', () => {
  it('pushes the books over one after the other and stands them up again', () => {
    expect(dominoLean(0, 0, 5)).toBe(0)
    expect(dominoLean(0.3, 0, 5)).toBeCloseTo(0.42)
    expect(dominoLean(0.3, 4, 5)).toBe(0)
    expect(dominoLean(1.2, 4, 5)).toBeCloseTo(0.42)
    expect(dominoLean(dominoDuration(5), 0, 5)).toBe(0)
    expect(dominoLean(dominoDuration(5), 4, 5)).toBe(0)
  })
})
