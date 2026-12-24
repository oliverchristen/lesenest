import { describe, expect, it } from 'vitest'
import { spineDirection } from './languages'

describe('spineDirection', () => {
  it('letters German, French, Italian and Romansh books from foot to head', () => {
    for (const code of ['ger', 'gsw', 'fre', 'ita', 'roh']) expect(spineDirection(code)).toBe('up')
  })

  it('letters English and other languages from head to foot', () => {
    for (const code of ['eng', 'dut', 'swe']) expect(spineDirection(code)).toBe('down')
  })

  it('letters a book without a known language like a German one', () => {
    for (const code of [undefined, '', 'und', 'mul']) expect(spineDirection(code)).toBe('up')
  })
})
