import type { Book } from '../types'
import { searchDnb, workKey } from './dnb'
import { searchGutenberg } from './gutenberg'
import { searchOpenLibrary, type SearchParams } from './openLibrary'

/** Guides about a book rank below the book itself. */
const STUDY_GUIDE = /interpretation|textanalyse|analyse|didaktik|lektürehilfe|materialien|unterricht|erläuterungen|königs|lernhilfe|arbeitsheft|kopiervorlage|lösungen|klasse|abitur|prüfung|referat|hausarbeit|bildungsroman|["„“]/i

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function textScore(book: Book, params: SearchParams): number {
  if (params.field === 'genre') return 0
  if (params.field === 'isbn') return book.isbn === params.text ? 30 : 0
  const query = normalize(params.text)
  const title = normalize(book.title)
  const authors = normalize(book.authors.join(' '))
  const words = query.split(' ')
  let score = 0
  if (params.field !== 'author') {
    if (title === query) score = 30
    else if (title.startsWith(query)) score = 20
    else if (words.every((w) => title.includes(w))) score = 12
    else if (words.every((w) => title.includes(w) || authors.includes(w))) score = 10
  }
  if (params.field !== 'title' && words.every((w) => authors.includes(w))) score = Math.max(score, 14)
  if (STUDY_GUIDE.test(book.title)) score -= 15
  // A cover is a cheap sign of a real, available book.
  if (!book.coverId && !book.coverImage) score -= 4
  return score
}

interface Scored {
  book: Book
  score: number
}

/** Fills gaps in one record with details from a duplicate found elsewhere. */
function mergeInto(target: Book, other: Book): Book {
  return {
    ...target,
    isbn: target.isbn ?? other.isbn,
    year: target.year && other.year ? Math.min(target.year, other.year) : target.year ?? other.year,
    coverId: target.coverId ?? other.coverId,
    coverImage: target.coverId ? target.coverImage : target.coverImage ?? other.coverImage,
    pages: target.pages ?? other.pages,
    subjects: target.subjects.length ? target.subjects : other.subjects,
    freeToRead: target.freeToRead || other.freeToRead,
    readLink: target.freeToRead ? target.readLink : other.readLink ?? target.readLink,
    archiveId: target.freeToRead ? target.archiveId : other.archiveId ?? target.archiveId,
  }
}

/**
 * Searches Open Library, the German National Library and Project Gutenberg at once,
 * merges duplicates and ranks by how well the title or author matches.
 * A source that fails is skipped; only if all fail does the search fail.
 */
export async function searchBooks(params: SearchParams, signal?: AbortSignal): Promise<Book[]> {
  const [openLibrary, dnb, gutenberg] = await Promise.allSettled([
    searchOpenLibrary(params, signal),
    params.freeOnly ? Promise.resolve([]) : searchDnb(params, signal),
    searchGutenberg(params, signal),
  ])
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (openLibrary.status === 'rejected' && dnb.status === 'rejected' && gutenberg.status === 'rejected') {
    throw openLibrary.reason
  }

  const scored: Scored[] = []
  if (openLibrary.status === 'fulfilled') {
    // Open Library's own order already reflects relevance and popularity.
    openLibrary.value.forEach((book, i) => scored.push({ book, score: textScore(book, params) + Math.max(0, 12 - i / 2) }))
  }
  if (dnb.status === 'fulfilled') {
    for (const { book, editions } of dnb.value) {
      scored.push({ book, score: textScore(book, params) + Math.min(editions, 10) * 1.2 })
    }
  }
  if (gutenberg.status === 'fulfilled') {
    gutenberg.value.forEach((book, i) => scored.push({ book, score: textScore(book, params) + Math.max(0, 6 - i / 4) + (params.freeOnly ? 4 : 0) }))
  }
  scored.sort((a, b) => b.score - a.score)

  const byKey = new Map<string, number>()
  const byIsbn = new Map<string, number>()
  const result: Book[] = []
  for (const { book } of scored) {
    const key = workKey(book.title, book.authors[0])
    const index = byKey.get(key) ?? (book.isbn ? byIsbn.get(book.isbn) : undefined)
    if (index !== undefined) {
      result[index] = mergeInto(result[index], book)
      continue
    }
    byKey.set(key, result.length)
    if (book.isbn) byIsbn.set(book.isbn, result.length)
    result.push(book)
  }
  const filtered = params.freeOnly ? result.filter((b) => b.freeToRead) : result
  return filtered.slice(0, 60)
}
