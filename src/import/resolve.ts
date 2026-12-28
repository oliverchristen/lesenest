import { normalize, searchBooks } from '../api/search'
import { latinName, toLatin } from '../library/script'
import type { Book, LibraryBook } from '../types'
import type { GoodreadsEntry } from './goodreads'

/** Goodreads adds the series to the title: «Die Tribute von Panem (Die Tribute von Panem, #1)». */
export function goodreadsTitle(title: string): string {
  return title.replace(/\s*\([^()]*#\s*[\d.]+[^()]*\)\s*$/, '').trim() || title
}

const surname = (author: string | undefined) => normalize(latinName(author ?? '')).split(' ').pop() ?? ''

/** Same work: the title without subtitle matches and the first author's surname does too. */
export function sameWork(a: { title: string; authors: string[] }, b: { title: string; authors: string[] }): boolean {
  const main = (title: string) => normalize(toLatin(goodreadsTitle(title)).replace(/\s*[:(].*$/, ''))
  return main(a.title) === main(b.title) && surname(a.authors[0]) === surname(b.authors[0])
}

/** The book of the library that an entry stands for, if it is there already. */
export function findInLibrary(entry: GoodreadsEntry, books: LibraryBook[]): LibraryBook | undefined {
  return books.find((b) => (entry.isbn && b.isbn === entry.isbn) || sameWork(b, entry))
}

const OWN_ID = 'goodreads/'

/** True for a book made from the export alone, because no catalogue knew it. */
export const isFromEntry = (book: Book) => book.id.startsWith(OWN_ID)

/** The entry as a book of its own, for books no catalogue knows: no cover, kept in the unsorted crate. */
export function bookFromEntry(entry: GoodreadsEntry): Book {
  const book: Book = {
    id: `${OWN_ID}${entry.goodreadsId}`,
    title: goodreadsTitle(entry.title),
    authors: entry.authors,
    subjects: [],
    languages: [],
    freeToRead: false,
  }
  if (entry.isbn) book.isbn = entry.isbn
  if (entry.year) book.year = entry.year
  if (entry.pages) book.pages = entry.pages
  return book
}

/**
 * Looks the entry up in the catalogues (by ISBN, then by title and author) for its cover and genre.
 * Falls back to the entry itself when nothing fits or the catalogues cannot be reached.
 */
export async function resolveEntry(entry: GoodreadsEntry, signal?: AbortSignal): Promise<Book> {
  const common = { freeOnly: false, language: 'any', limit: 10 } as const
  try {
    if (entry.isbn) {
      const found = await searchBooks({ ...common, text: entry.isbn, field: 'isbn' }, signal)
      const hit = found.find((b) => b.isbn === entry.isbn) ?? found.find((b) => sameWork(b, entry))
      if (hit) return { ...hit, isbn: hit.isbn ?? entry.isbn }
    }
    const text = `${goodreadsTitle(entry.title)} ${entry.authors[0] ?? ''}`.trim()
    const found = await searchBooks({ ...common, text, field: 'all' }, signal)
    const hit = found.find((b) => sameWork(b, entry))
    if (hit) return { ...hit, isbn: entry.isbn ?? hit.isbn }
  } catch (error) {
    if (signal?.aborted) throw error
  }
  return bookFromEntry(entry)
}

/** Runs `task` over `items` with at most `limit` running at once, keeping the order. */
export async function mapLimited<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await task(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
