import type { LibraryBook } from '../types'
import { toLatin } from './script'

/** Lower case, without accents and punctuation, so «Zoë» is found by «zoe» and «Strasse» by «Straße». */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** How well a book fits, higher is better; 0 when a word of the query is missing. */
function score(book: LibraryBook, query: string, words: string[]): number {
  const title = fold(book.title)
  const text = ` ${title} ${fold(book.authors.join(' '))} ${fold(book.series?.name ?? '')} `
  if (!words.every((w) => text.includes(w))) return 0
  if (title === query) return 5
  if (title.startsWith(query)) return 4
  // Whole words or their beginnings count more than letters from the middle of a word.
  if (words.every((w) => text.includes(` ${w}`))) return words.every((w) => ` ${title}`.includes(` ${w}`)) ? 3 : 2
  return 1
}

/** The reader's own books that match by title, author, series or ISBN, best match first. */
export function searchLibrary(books: LibraryBook[], text: string): LibraryBook[] {
  const query = fold(toLatin(text))
  if (!query) return []
  const isbn = text.replace(/[\s-]/g, '').toUpperCase()
  if (/^(\d{9}[\dX]|\d{13})$/.test(isbn)) {
    const exact = books.filter((b) => b.isbn?.replace(/-/g, '').toUpperCase() === isbn)
    if (exact.length) return exact
  }
  const words = query.split(' ')
  return books
    .map((book) => ({ book, score: score(book, query, words) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.book.title.localeCompare(b.book.title))
    .map((r) => r.book)
}
