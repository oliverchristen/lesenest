import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ComparableWork } from '../api/openLibrary'
import type { Book } from '../types'
import { findSimilarBooks, rankSimilar, tellingSubjects, withoutDoubles } from './similar'

const candidate = (title: string, author: string, subjects: string[], readers = 100): ComparableWork => ({ id: title, title, authors: [author], subjects, readers })
const INK = { title: 'Tintenherz', authors: ['Cornelia Funke'] }
const SUBJECTS = ['Fantasy', 'Bookbinding', 'Books and reading', 'Magic', "Children's fiction"]
const KEYS = ['fantasy', 'bookbinding', 'books_and_reading', 'magic', 'juvenile_fiction']
const titles = (books: { title: string }[]) => books.map((b) => b.title)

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

  it('leaves out books hardly anyone knows, except the author\'s own', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [candidate('Kaum bekannt', 'E', KEYS, 2), candidate('Eins', 'Funke, Cornelia', KEYS, 0)])
    expect(titles(ranked)).toEqual(['Eins'])
  })

  it('leads from a children\'s book to no horror, romance or books for adults', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [
      candidate('Grusel', 'F', [...KEYS, 'horror_tales']),
      candidate('Liebe und Feen', 'I', [...KEYS, 'love_stories']),
      candidate('Liebe und Feen, Band 2', 'I', KEYS),
      candidate('Für Grosse', 'G', KEYS.filter((k) => k !== 'juvenile_fiction')),
      candidate('Erotik', 'H', [...KEYS, 'erotic_fiction']),
    ])
    expect(ranked).toEqual([])
  })
})

describe('withoutDoubles', () => {
  it('leaves out the book itself, retellings, guides, school editions and doubles', () => {
    const book = (title: string, author: string): Book => ({ id: title, title, authors: [author], subjects: [], languages: [], freeToRead: false })
    expect(titles(withoutDoubles(INK, [
      book('Tintenherz', 'Cornelia Funke'), book('Tintenherz: das Hörbuch', 'Rainer Strecker'), book('Lektürehilfe Fantasy', 'D'),
      book('Emma. Zweisprachige Ausgabe', 'Jane Austen'), book('Momo', 'Michael Ende'), book('Momo (Roman)', 'Michael Ende'),
    ]))).toEqual(['Momo'])
  })
})

describe('findSimilarBooks', () => {
  const text = 'Die Geschichte von einem Mann, der mit sich und der Welt nicht im Reinen ist.'
  const book: Book = { id: '/works/0', title: 'Tintenherz', authors: ['Cornelia Funke'], subjects: SUBJECTS, languages: ['ger'], language: 'ger', freeToRead: false }
  function stub(names: string[], failing = 0) {
    const docs = names.map((title, i) => ({
      key: `/works/${i + 1}`, title, author_name: [title.startsWith('Von A') ? 'Autor A' : `Autor ${i}`], subject: KEYS, subject_key: KEYS, readinglog_count: 100 - i,
      editions: { docs: [{ key: `/books/${i + 1}`, title, language: [title === 'English' ? 'eng' : 'ger'] }] },
    }))
    const result = Object.fromEntries(docs.map((d) => [d.key, d.title.includes('Ohne Text') ? {} : { description: text }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('dnb.de') || (url.includes('search.json') && failing-- > 0)) return new Response('', { status: 503 })
      return new Response(JSON.stringify(url.includes('get_many') ? { result } : { docs }))
    }))
  }

  it('suggests only books in the same language, with a text and not skipped', async () => {
    stub(['Gut', 'English', 'Ohne Text', 'Verworfen', 'Auch gut'])
    expect(titles(await findSimilarBooks(book, 'en', new Set(['verworfen|3'])))).toEqual(['Gut', 'Auch gut'])
  })

  it('finds nothing rather than a single book', async () => {
    stub(['Gut', 'English'])
    expect(await findSimilarBooks(book, 'de', new Set())).toEqual([])
  })

  it('counts two books per author only among those with a text', async () => {
    stub(['Von A Ohne Text 1', 'Von A Ohne Text 2', 'Von A 3', 'Von A 4', 'Von A 5'])
    expect(titles(await findSimilarBooks(book, 'de', new Set()))).toEqual(['Von A 3', 'Von A 4'])
  })

  it('sends a failed request again, and fails when the catalogue stays away', async () => {
    vi.useFakeTimers()
    try {
      stub(['Gut', 'Auch gut'], 2)
      const found = findSimilarBooks(book, 'de', new Set())
      await vi.runAllTimersAsync()
      expect(titles(await found)).toEqual(['Gut', 'Auch gut'])
      stub(['Gut', 'Auch gut'], 1000)
      const failed = expect(findSimilarBooks(book, 'de', new Set())).rejects.toThrow('503')
      await vi.runAllTimersAsync()
      await failed
    } finally {
      vi.useRealTimers()
    }
  })
})
