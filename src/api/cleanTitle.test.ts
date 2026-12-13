import { describe, expect, it } from 'vitest'
import { cleanTitle } from './openLibrary'

describe('cleanTitle', () => {
  it('drops catalogue notes', () => {
    expect(cleanTitle('Vampir [microform]')).toBe('Vampir')
    expect(cleanTitle("Gibt's Probleme? (German Edition)")).toBe("Gibt's Probleme?")
    expect(cleanTitle('Faust.')).toBe('Faust')
  })

  it('keeps real titles', () => {
    expect(cleanTitle('Der Schlimme Anfang / The Bad Beginning')).toBe('Der Schlimme Anfang / The Bad Beginning')
    expect(cleanTitle('Die Schatzinsel (Roman)')).toBe('Die Schatzinsel (Roman)')
  })
})
