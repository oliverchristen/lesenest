import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { matchCategory, matchShelf, pruneShelves, resortBooks, tidyShelves } from './sorting'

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

describe('tidyShelves', () => {
  it('folds a second automatic shelf of the same genre into the first, with its books', () => {
    const shelves = [shelf('history', { id: 'h1', auto: true }), shelf('comic', { id: 'c', auto: true }), shelf('history', { id: 'h2', auto: true })]
    const books = [libraryBook({ id: 'a', shelfId: 'h1' }), libraryBook({ id: 'b', shelfId: 'c' }), libraryBook({ id: 'd', shelfId: 'h2', pinned: true })]
    const tidy = tidyShelves({ shelves, books })
    expect(tidy.shelves.map((s) => s.id)).toEqual(['h1', 'c'])
    expect(tidy.books.find((b) => b.id === 'd')?.shelfId).toBe('h1')
  })

  it('drops an automatic shelf left empty', () => {
    const shelves = [shelf('history', { id: 'h1', auto: true }), shelf('comic', { id: 'c', auto: true })]
    const tidy = tidyShelves({ shelves, books: [libraryBook({ shelfId: 'c' })] })
    expect(tidy.shelves.map((s) => s.id)).toEqual(['c'])
  })

  it('folds a shelf made by hand into an earlier one of the same genre, which then stays', () => {
    const shelves = [shelf('history', { id: 'h1', auto: true }), shelf('comic', { id: 'c', auto: true }), shelf('history', { id: 'h2' })]
    const books = [libraryBook({ id: 'a', shelfId: 'h1' }), libraryBook({ id: 'b', shelfId: 'c' })]
    const tidy = tidyShelves({ shelves, books })
    expect(tidy.shelves.map((s) => s.id)).toEqual(['h1', 'c'])
    expect(tidy.shelves[0].auto).toBeUndefined()
  })

  it('folds two custom shelves with the same label, whatever the case', () => {
    const shelves = [shelf('custom', { id: 'x', customLabel: 'Ferien' }), shelf('custom', { id: 'y', customLabel: ' ferien ' })]
    const tidy = tidyShelves({ shelves, books: [libraryBook({ id: 'a', shelfId: 'y' })] })
    expect(tidy.shelves.map((s) => s.id)).toEqual(['x'])
    expect(tidy.books[0].shelfId).toBe('x')
  })

  it('leaves a tidy library as it is', () => {
    const shelves = [shelf('history', { id: 'h1', auto: true }), shelf('poetry', { id: 'p' }), shelf('custom', { id: 'x', customLabel: 'Ferien' })]
    const state = { shelves, books: [libraryBook({ shelfId: 'h1' })] }
    expect(tidyShelves(state)).toBe(state)
  })
})
