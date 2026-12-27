import { describe, expect, it } from 'vitest'
import { defaultWeather, landscapeFor, seasonOf, windowMistsOver } from './season'

describe('seasonOf', () => {
  it('changes with the first day of March, June, September and December', () => {
    expect(seasonOf(new Date(2027, 1, 28))).toBe('winter')
    expect(seasonOf(new Date(2027, 2, 1))).toBe('spring')
    expect(seasonOf(new Date(2027, 4, 31))).toBe('spring')
    expect(seasonOf(new Date(2027, 5, 1))).toBe('summer')
    expect(seasonOf(new Date(2027, 8, 1))).toBe('autumn')
    expect(seasonOf(new Date(2027, 10, 30))).toBe('autumn')
    expect(seasonOf(new Date(2026, 11, 1))).toBe('winter')
  })
})

describe('landscapeFor', () => {
  it('follows the season, except that snow turns everything white', () => {
    expect(landscapeFor('summer', 'sunny')).toBe('summer')
    expect(landscapeFor('autumn', 'rain')).toBe('autumn')
    expect(landscapeFor('autumn', 'snow')).toBe('winter')
    expect(landscapeFor('winter', 'sunny')).toBe('winter')
  })
})

describe('windowMistsOver', () => {
  it('needs both winter and snow', () => {
    expect(windowMistsOver('winter', 'snow')).toBe(true)
    expect(windowMistsOver('winter', 'sunny')).toBe(false)
    expect(windowMistsOver('summer', 'snow')).toBe(false)
  })
})

describe('defaultWeather', () => {
  it('snows only in winter and otherwise goes with the light or dark room', () => {
    expect(defaultWeather('winter', false)).toBe('snow')
    expect(defaultWeather('summer', false)).toBe('sunny')
    expect(defaultWeather('summer', true)).toBe('clear')
  })
})
