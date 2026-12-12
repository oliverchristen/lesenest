import { describe, expect, it } from 'vitest'
import { toIsbn13 } from './isbn'

describe('toIsbn13', () => {
  it('accepts a valid ISBN-13 with hyphens', () => {
    expect(toIsbn13('978-3-499-01321-8')).toBe('9783499013218')
  })

  it('converts an ISBN-10, including one ending in X', () => {
    expect(toIsbn13('3-499-01321-5')).toBe('9783499013218')
    expect(toIsbn13('080442957X')).toBe('9780804429573')
  })

  it('rejects misreads and other barcodes', () => {
    expect(toIsbn13('9783499013219')).toBeNull()
    expect(toIsbn13('4006381333931')).toBeNull()
    expect(toIsbn13('Tschick')).toBeNull()
  })
})
