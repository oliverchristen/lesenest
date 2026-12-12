import { describe, expect, it } from 'vitest'
import { coverQuery, coverScore, ocrLanguages, readText, type CoverLine } from './query'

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
