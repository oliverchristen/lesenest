import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ComparableWork } from '../api/openLibrary'
import type { Book } from '../types'
import { findPicks, findSimilarBooks, pickSimilarBooks, rankSimilar, tellingSubjects, withoutDoubles } from './similar'

const { similarBooks } = vi.hoisted(() => ({ similarBooks: vi.fn() }))
vi.mock('../backend', () => ({ loadBackend: () => Promise.resolve({ similarBooks }) }))

const candidate = (title: string, author: string, subjects: string[], readers = 100): ComparableWork => ({ id: title, title, authors: [author], subjects, readers })
const INK = { title: 'Tintenherz', authors: ['Cornelia Funke'] }
const SUBJECTS = ['Fantasy', 'Bookbinding', 'Books and reading', 'Magic', "Children's fiction"]
const KEYS = ['fantasy', 'bookbinding', 'books_and_reading', 'magic', 'juvenile_fiction']
/** Books about something else, so that the subjects of the others count as rare. */
const OTHERS = Array.from({ length: 30 }, (_, i) => candidate(`Anderes ${i}`, `Z${i}`, ['gardening']))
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
      candidate('Nur Magie', 'A', ['fantasy', 'magic', 'books_and_reading', 'juvenile_fiction']),
      candidate('Das Buch der Bücher', 'B', KEYS),
      candidate('Noch mehr Magie', 'C', ['fantasy', 'magic', 'books_and_reading', 'juvenile_fiction'], 20),
      ...OTHERS,
    ])
    expect(titles(ranked)).toEqual(['Das Buch der Bücher', 'Nur Magie', 'Noch mehr Magie'])
  })

  it('leaves out books hardly anyone knows, except the author\'s own', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [candidate('Kaum bekannt', 'E', KEYS, 2), candidate('Eins', 'Funke, Cornelia', KEYS, 0), ...OTHERS])
    expect(titles(ranked)).toEqual(['Eins'])
  })

  it('takes neither a common format nor a common genre for a likeness', () => {
    const comics = ['Comic books, strips, etc.', 'Graphic novels', 'Comics & graphic novels, general']
    const other = ['comic_books_strips_etc.', 'graphic_novels', 'comics__graphic_novels_general', 'authors_austrian']
    expect(rankSimilar({ authors: ['Míriam Bonastre Tur'] }, comics, [candidate('Kafka kurz und knapp', 'A', other), candidate('Fun Home', 'B', other), ...OTHERS])).toEqual([])
    const crime = ['Detective and mystery stories', 'Crime fiction', 'Cheese']
    expect(titles(rankSimilar({ authors: ['X'] }, crime, [
      candidate('Irgendein Krimi', 'A', ['detective_and_mystery_stories', 'crime_fiction']),
      candidate('Mord in der Käserei', 'B', ['detective_and_mystery_stories', 'crime_fiction', 'cheese']),
      ...OTHERS,
    ]))).toEqual(['Mord in der Käserei'])
  })

  it('needs more than one common subject outside of a genre', () => {
    const ranked = rankSimilar({ authors: ['X'] }, ['Popes', 'Popes, fiction', 'Freemasons'], [
      candidate('Nur Päpste', 'A', ['popes', 'popes_fiction'], 5000), candidate('Päpste und Freimaurer', 'B', ['popes', 'freemasons'], 5000), ...OTHERS,
    ])
    expect(titles(ranked)).toEqual(['Päpste und Freimaurer'])
  })

  it('leads from a children\'s book to no horror, romance or books for adults', () => {
    const ranked = rankSimilar(INK, SUBJECTS, [
      candidate('Grusel', 'F', [...KEYS, 'horror_tales']),
      candidate('Liebe und Feen', 'I', [...KEYS, 'love_stories']),
      candidate('Liebe und Feen, Band 2', 'I', KEYS),
      candidate('Für Grosse', 'G', KEYS.filter((k) => k !== 'juvenile_fiction')),
      candidate('Erotik', 'H', [...KEYS, 'erotic_fiction']),
      candidate('Für Kinder', 'J', KEYS),
      ...OTHERS,
    ])
    expect(titles(ranked)).toEqual(['Für Kinder'])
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
    const others = OTHERS.map((o) => ({ key: `/works/${o.id}`, title: o.title, author_name: o.authors, subject: o.subjects, subject_key: o.subjects, readinglog_count: 100, editions: { docs: [] } }))
    const result = Object.fromEntries(docs.map((d) => [d.key, d.title.includes('Ohne Text') ? {} : { description: text }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('dnb.de') || (url.includes('search.json') && failing-- > 0)) return new Response('', { status: 503 })
      return new Response(JSON.stringify(url.includes('get_many') ? { result } : { docs: [...docs, ...others] }))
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

  const pick = (title: string, author: string, original = title) => ({ title, original, author })

  it('shows picks of the AI only when the catalogue has them with the same title and author', async () => {
    stub(['Gut', 'Auch gut', 'Ohne Text', 'English'])
    const picks = [pick('Auch gut', 'Autor 1'), pick('Erfunden', 'Autor 0'), pick('Gut', 'Fremde Autorin'), pick('Übersetzt', 'Autor 0', 'Gut'), pick('Ohne Text', 'Autor 2'), pick('English', 'Autor 3')]
    expect(titles(await findPicks(book, picks, 'ger', new Set()))).toEqual(['Auch gut', 'Gut'])
    expect(await findPicks(book, picks, 'ger', new Set(['gut|0']))).toEqual([])
  })

  it('finds picks the catalogue lists with another subtitle, the shortest title first', async () => {
    stub(['Von A: Limitierte Ausgabe mit Karten', 'Von A: Band 1', 'Zweites Buch'])
    expect(titles(await findPicks(book, [pick('Von A: Wie alles begann', 'Autor A'), pick('Zweites Buch. Roman', 'Autor 2')], 'ger', new Set()))).toEqual(['Von A: Band 1', 'Zweites Buch'])
  })

  it('prefers the picks of the AI and falls back to the subjects', async () => {
    stub(['Gut', 'Auch gut', 'Drittes'])
    similarBooks.mockResolvedValueOnce([pick('Drittes', 'Autor 2'), pick('Gut', 'Autor 0')])
    const picked = await pickSimilarBooks(book, 'de', new Set())
    expect([picked.byAi, titles(picked.books)]).toEqual([true, ['Drittes', 'Gut']])
    for (const answer of [() => Promise.resolve(null), () => Promise.resolve([pick('Drittes', 'Autor 2')]), () => Promise.reject(new Error('down'))]) {
      similarBooks.mockImplementationOnce(answer)
      const found = await pickSimilarBooks(book, 'de', new Set())
      expect([found.byAi, titles(found.books)]).toEqual([false, ['Gut', 'Auch gut', 'Drittes']])
    }
  })
})
