import { afterEach, describe, expect, it, vi } from 'vitest'
import { libraryBook } from '../test/factories'
import type { GoodreadsEntry } from './goodreads'
import { bookFromEntry, findInLibrary, goodreadsTitle, mapLimited, resolveEntry, sameWork } from './resolve'

vi.mock('../api/search', async (original) => ({ ...(await original<typeof import('../api/search')>()), searchBooks: vi.fn() }))
const { searchBooks } = await import('../api/search')

const entry = (overrides: Partial<GoodreadsEntry> = {}): GoodreadsEntry => ({
  goodreadsId: '42', title: 'Tschick', authors: ['Wolfgang Herrndorf'], status: 'read', ...overrides,
})

afterEach(() => vi.mocked(searchBooks).mockReset())

describe('goodreadsTitle', () => {
  it('drops the series Goodreads adds to the title', () => {
    expect(goodreadsTitle('Die Tribute von Panem (Die Tribute von Panem, #1)')).toBe('Die Tribute von Panem')
    expect(goodreadsTitle('Harry Potter (Harry Potter, #4.5)')).toBe('Harry Potter')
    expect(goodreadsTitle('Faust (Reclam)')).toBe('Faust (Reclam)')
  })
})

describe('matching', () => {
  it('finds a book by ISBN or by title and surname', () => {
    const books = [libraryBook({ id: 'a', isbn: '9783499256356' }), libraryBook({ id: 'b', title: 'Momo', authors: ['Michael Ende'] })]
    expect(findInLibrary(entry({ title: 'Anything', isbn: '9783499256356' }), books)?.id).toBe('a')
    expect(findInLibrary(entry({ title: 'Momo: oder Die seltsame Geschichte', authors: ['Michael  Ende'] }), books)?.id).toBe('b')
    expect(findInLibrary(entry({ title: 'Momo', authors: ['Someone Else'] }), books)).toBeUndefined()
  })

  it('compares the main title without the series', () => {
    expect(sameWork({ title: 'Tschick (Tschick, #1)', authors: ['W. Herrndorf'] }, { title: 'Tschick', authors: ['Wolfgang Herrndorf'] })).toBe(true)
  })
})

describe('resolveEntry', () => {
  it('takes the catalogue record found by ISBN', async () => {
    vi.mocked(searchBooks).mockResolvedValueOnce([libraryBook({ id: '/works/OL9W', isbn: '9783499256356', coverId: 7 })])
    const book = await resolveEntry(entry({ isbn: '9783499256356' }))
    expect(book).toMatchObject({ id: '/works/OL9W', coverId: 7 })
  })

  it('falls back to title and author, then to the entry itself', async () => {
    vi.mocked(searchBooks).mockResolvedValueOnce([]).mockResolvedValueOnce([libraryBook({ id: '/works/OL1W', title: 'Tschick' })])
    expect((await resolveEntry(entry({ isbn: '9783499256356' }))).id).toBe('/works/OL1W')
    expect(vi.mocked(searchBooks).mock.calls[1][0]).toMatchObject({ text: 'Tschick Wolfgang Herrndorf', field: 'all' })

    vi.mocked(searchBooks).mockRejectedValueOnce(new Error('offline'))
    expect(await resolveEntry(entry({ title: 'Ein Buch (Reihe, #2)', pages: 120 }))).toEqual(bookFromEntry(entry({ title: 'Ein Buch (Reihe, #2)', pages: 120 })))
    expect(bookFromEntry(entry({ title: 'Ein Buch (Reihe, #2)' }))).toMatchObject({ id: 'goodreads/42', title: 'Ein Buch', subjects: [] })
  })
})

describe('mapLimited', () => {
  it('keeps the order and never runs more than the limit at once', async () => {
    let running = 0
    let most = 0
    const result = await mapLimited([5, 1, 3, 2, 4], 2, async (n) => {
      running += 1
      most = Math.max(most, running)
      await new Promise((r) => setTimeout(r, n))
      running -= 1
      return n * 10
    })
    expect(result).toEqual([50, 10, 30, 20, 40])
    expect(most).toBe(2)
  })
})
