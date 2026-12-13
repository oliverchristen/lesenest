import { describe, expect, it } from 'vitest'
import { coverQuery, coverQueryIsSure, coverScore, ocrLanguages, readText, type CoverLine } from './query'

const line = (text: string, height: number, top: number, confidence = 85): CoverLine => ({ text, height, top, confidence })

describe('coverQuery', () => {
  it('keeps the biggest lines in reading order', () => {
    expect(coverQuery([
      line('ROMAN', 20, 10),
      line('Martin Suter', 60, 40),
      line('Small World', 110, 300),
      line('Diogenes', 18, 900),
    ])).toBe('Martin Suter Small World')
  })

  it('drops noise, unsure lines and stray characters', () => {
    expect(coverQuery([
      line('|| ~~ ;;', 120, 5),
      line('Der Vorleser!', 90, 100),
      line('Bernhard Schlink', 70, 400, 30),
    ])).toBe('Der Vorleser')
  })

  it('returns nothing when no words were read', () => {
    expect(coverQuery([])).toBe('')
    expect(coverQuery([line('12 34', 80, 0)])).toBe('')
  })
})

describe('ocrLanguages', () => {
  it('reads covers in the UI language and English', () => {
    expect(ocrLanguages('de')).toEqual(['deu', 'eng'])
    expect(ocrLanguages('rm')).toEqual(['deu', 'eng'])
    expect(ocrLanguages('en')).toEqual(['eng'])
  })
})

describe('coverScore and readText', () => {
  it('prefers the pass with more confident words', () => {
    const good = [line('Der Vorleser', 90, 100, 90)]
    const poor = [line('Dcr V0r', 90, 100, 45)]
    expect(coverScore(good)).toBeGreaterThan(coverScore(poor))
    expect(coverScore([line('~~', 50, 0)])).toBe(0)
  })

  it('lists what was read', () => {
    expect(readText([line('Der | Vorleser', 90, 0), line('~', 10, 50), line('Schlink', 40, 80)])).toBe('Der Vorleser · Schlink')
  })
})

describe('coverQueryIsSure', () => {
  it('trusts a clearly read title', () => {
    expect(coverQueryIsSure([line('Small World', 110, 300, 88), line('Martin Suter', 60, 40, 85)])).toBe(true)
  })

  it('does not trust a few letters read off decorative lettering', () => {
    expect(coverQueryIsSure([line('ALL', 120, 200, 80), line('rm', 20, 400, 60)])).toBe(false)
    expect(coverQueryIsSure([line('Hooky Ma', 120, 200, 55)])).toBe(false)
    expect(coverQueryIsSure([])).toBe(false)
  })

  it('does not trust a line read in scraps', () => {
    expect(coverQueryIsSure([line('cl n Ill chen bis zum Plat', 90, 500, 80)])).toBe(false)
    expect(coverQueryIsSure([line('Das Witzebuch', 100, 400, 85), line('Lachen bis zum Platzen', 70, 500, 82)])).toBe(true)
    expect(coverQueryIsSure([line('Es war einmal', 100, 400, 85)])).toBe(true)
    expect(coverQueryIsSure([line('All Quiet on the Western Front', 100, 400, 85)])).toBe(true)
    expect(coverQueryIsSure([line('A Man Called Ove', 100, 400, 85)])).toBe(true)
  })
})
