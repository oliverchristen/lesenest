import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { newArrivals } from './useArrivals'

describe('newArrivals', () => {
  const a = libraryBook({ id: 'a', addedAt: '2026-12-01T00:00:00Z' })
  const b = libraryBook({ id: 'b', addedAt: '2026-12-03T00:00:00Z' })
  const c = libraryBook({ id: 'c', addedAt: '2026-12-02T00:00:00Z' })

  it('finds the books added since the library was last seen, newest first', () => {
    expect(newArrivals([a, b, c], new Set(['a']))).toEqual({ ids: new Set(['b', 'c']), latest: 'b' })
  })

  it('lets nothing arrive on a first visit or when a whole library loads at once', () => {
    expect(newArrivals([a, b], null).latest).toBeNull()
    const many = Array.from({ length: 6 }, (_, i) => libraryBook({ id: `m${i}` }))
    expect(newArrivals(many, new Set()).latest).toBeNull()
  })
})
