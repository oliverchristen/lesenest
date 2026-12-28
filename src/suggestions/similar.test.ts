import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RatedBook } from '../api/openLibrary'
import type { Book } from '../types'
import { findSimilarBooks, rankSimilar, tellingSubjects } from './similar'

const candidate = (title: string, author: string, subjects: string[], readers = 100): RatedBook => ({
  book: { id: title, title, authors: [author], subjects, languages: ['ger'], language: 'ger', freeToRead: false }, subjects, readers,
})
const INK = { title: 'Tintenherz', authors: ['Cornelia Funke'] }
const SUBJECTS = ['Fantasy', 'Bookbinding', 'Books and reading', 'Magic', "Children's fiction"]
const KEYS = ['fantasy', 'bookbinding', 'books_and_reading', 'magic', 'juvenile_fiction']
const titles = (books: Book[]) => books.map((b) => b.title)

afterEach(() => vi.unstubAllGlobals())

describe('tellingSubjects', () => {
  it('keeps what a book is about and drops formats, languages and lists', () => {
    expect(tellingSubjects(['Fiction, general', 'German language', 'Large type books', 'Philosophy and ethics', 'New York Times reviewed', 'Philosophy and ethics', 'Detective and mystery stories']))
      .toEqual(['philosophy_and_ethics', 'detective_and_mystery_stories'])
  })
})

describe('rankSimilar', () => {
  it('puts books with more and rarer common subjects first', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [
      candidate('Nur Magie', 'A', ['fantasy', 'magic', 'juvenile_fiction']),
      candidate('Das Buch der Bücher', 'B', KEYS),
      candidate('Noch mehr Magie', 'C', ['fantasy', 'magic', 'juvenile_fiction'], 20),
      ...Array.from({ length: 10 }, (_, i) => candidate(`Anderes ${i}`, `Z${i}`, ['gardening'])),
    ])
    expect(titles(ranked)).toEqual(['Das Buch der Bücher', 'Nur Magie', 'Noch mehr Magie'])
  })

  it('leaves out the book itself, study guides, unknown books and more than two per author', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [
      candidate('Tintenherz', 'Cornelia Funke', KEYS),
      candidate('Tintenherz: das Hörbuch', 'Rainer Strecker', KEYS),
      candidate('Lektürehilfe Fantasy', 'D', KEYS),
      candidate('Kaum bekannt', 'E', KEYS, 2),
      ...['Eins', 'Zwei', 'Drei'].map((t) => candidate(t, 'Funke, Cornelia', KEYS)),
    ])
    expect(titles(ranked)).toEqual(['Eins', 'Zwei'])
  })

  it('leads from a children\'s book to no horror, romance or books for adults', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [
      candidate('Grusel', 'F', [...KEYS, 'horror_tales']),
      candidate('Liebe und Feen', 'I', [...KEYS, 'love_stories']),
      candidate('Für Grosse', 'G', KEYS.filter((k) => k !== 'juvenile_fiction')),
      candidate('Erotik', 'H', [...KEYS, 'erotic_fiction']),
    ])
    expect(ranked).toEqual([])
  })
})

describe('findSimilarBooks', () => {
  const text = 'Die Geschichte von einem Mann, der mit sich und der Welt nicht im Reinen ist.'
  const book: Book = { id: '/works/0', title: 'Tintenherz', authors: ['Cornelia Funke'], subjects: SUBJECTS, languages: ['ger'], language: 'ger', freeToRead: false }
  function stub(names: string[]) {
    const docs = names.map((title, i) => ({
      key: `/works/${i + 1}`, title, author_name: [`Autor ${i}`], subject: KEYS, subject_key: KEYS, readinglog_count: 100 - i,
      editions: { docs: [{ key: `/books/${i + 1}`, title, language: [title === 'English' ? 'eng' : 'ger'] }] },
    }))
    const result = Object.fromEntries(docs.map((d) => [d.key, d.title === 'Ohne Text' ? {} : { description: text }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('dnb.de') ? new Response('', { status: 500 }) : new Response(JSON.stringify(url.includes('get_many') ? { result } : { docs })))))
  }

  it('suggests only books in the same language, with a text and not skipped', async () => {
    stub(['Gut', 'English', 'Ohne Text', 'Verworfen', 'Auch gut'])
    expect(titles(await findSimilarBooks(book, 'en', new Set(['verworfen|3'])))).toEqual(['Gut', 'Auch gut'])
  })

  it('finds nothing rather than a single book', async () => {
    stub(['Gut', 'English'])
    expect(await findSimilarBooks(book, 'de', new Set())).toEqual([])
  })
})
