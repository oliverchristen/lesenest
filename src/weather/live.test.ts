import { describe, expect, it } from 'vitest'
import { forecastUrl, roundCoordinate, weatherFromCode } from './live'

describe('roundCoordinate', () => {
  it('keeps one decimal, about 10 km', () => {
    expect(roundCoordinate(47.37689)).toBe(47.4)
    expect(roundCoordinate(8.54169)).toBe(8.5)
    expect(roundCoordinate(-0.04)).toBe(-0)
  })
})

describe('forecastUrl', () => {
  it('sends only rounded coordinates', () => {
    const url = new URL(forecastUrl(47.37689, 8.54169))
    expect(url.origin).toBe('https://api.open-meteo.com')
    expect(url.searchParams.get('latitude')).toBe('47.4')
    expect(url.searchParams.get('longitude')).toBe('8.5')
    expect(url.searchParams.get('current')).toBe('weather_code,is_day')
  })
})

describe('weatherFromCode', () => {
  it('maps snow, rain and dry weather', () => {
    expect(weatherFromCode(73, true)).toBe('snow')
    expect(weatherFromCode(86, false)).toBe('snow')
    expect(weatherFromCode(61, true)).toBe('rain')
    expect(weatherFromCode(81, true)).toBe('rain')
    expect(weatherFromCode(95, false)).toBe('rain')
    expect(weatherFromCode(0, true)).toBe('sunny')
    expect(weatherFromCode(3, false)).toBe('clear')
    expect(weatherFromCode(45, true)).toBe('sunny')
  })
})
