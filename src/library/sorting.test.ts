import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { matchCategory, matchShelf, pruneShelves, resortBooks } from './sorting'

describe('matchCategory', () => {
  it('prefers a specific genre over the broad novel category', () => {
    expect(matchCategory(['Fiction', 'Detective and mystery stories'])).toBe('crime')
  })

  it('understands German subject words from the DNB', () => {
    expect(matchCategory(['Jugendbuch'])).toBe('children')
    expect(matchCategory(['Erzählende Literatur'])).toBe('novel')
  })

  it('returns null when nothing fits', () => {
    expect(matchCategory(['Cooking'])).toBeNull()
  })
})

describe('matchShelf', () => {
  it('picks the shelf whose category matches', () => {
    const shelves = [shelf('novel'), shelf('crime')]
    expect(matchShelf(['Murder', 'Fiction'], shelves)).toBe('shelf-crime')
  })

  it('matches custom shelves by their label', () => {
    expect(matchShelf(['Cookery', 'Baking'], [shelf('custom', { customLabel: 'Baking' })])).toBe('shelf-custom')
  })
})

describe('pruneShelves', () => {
  it('drops empty automatic shelves but keeps shelves the user made', () => {
    const shelves = [shelf('comic', { auto: true }), shelf('crime', { auto: true }), shelf('poetry')]
    const books = [libraryBook({ shelfId: 'shelf-crime' })]
    expect(pruneShelves(shelves, books).map((s) => s.id)).toEqual(['shelf-crime', 'shelf-poetry'])
  })
})

describe('resortBooks', () => {
  it('leaves books placed by hand where they are', () => {
    const shelves = [shelf('crime'), shelf('novel')]
    const pinned = libraryBook({ id: 'a', subjects: ['mystery'], shelfId: 'shelf-novel', pinned: true })
    const loose = libraryBook({ id: 'b', subjects: ['mystery'], shelfId: 'shelf-novel' })
    const [a, b] = resortBooks([pinned, loose], shelves)
    expect(a.shelfId).toBe('shelf-novel')
    expect(b.shelfId).toBe('shelf-crime')
  })
})
