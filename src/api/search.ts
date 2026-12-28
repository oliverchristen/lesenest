import { hasCyrillic, latinBook, toLatin } from '../library/script'
import type { Book } from '../types'
import { searchDnb } from './dnb'
import { searchGutenberg } from './gutenberg'
import { searchHelveticat } from './helveticat'
import { searchOpenLibrary, type SearchParams } from './openLibrary'

/** Guides about a book rank below the book itself. */
export const STUDY_GUIDE = /interpretation|textanalyse|analyse|didaktik|lektürehilfe|materialien|unterricht|erläuterungen|königs|lernhilfe|arbeitsheft|kopiervorlage|lösungen|klasse|abitur|prüfung|referat|hausarbeit|bildungsroman|["„“]/i

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function textScore(book: Book, params: SearchParams): number {
  if (params.field === 'genre') return 0
  if (params.field === 'isbn') return book.isbn === params.text ? 30 : 0
  const query = normalize(toLatin(params.text))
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

/** Keys to find the same work in another catalogue; null without an author, where a title alone says too little. */
function titleKeys(book: Book): { full: string; main: string } | null {
  if (!book.authors[0]) return null
  const surname = book.authors[0].toLowerCase().split(/\s+/).pop()
  const key = (title: string) => `${normalize(title)}|${surname}`
  return { full: key(book.title), main: key(book.title.replace(/\s*[:(].*$/, '')) }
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
    ...(target.series ?? other.series ? { series: target.series ?? other.series } : {}),
  }
}

/**
 * Searches Open Library, the German National Library, Project Gutenberg and, for Romansh, the Swiss National Library at once,
 * merges duplicates and ranks by how well the title or author matches.
 * A source that fails is skipped; only if all fail does the search fail.
 */
export async function searchBooks(params: SearchParams, signal?: AbortSignal): Promise<Book[]> {
  const [openLibrary, dnb, gutenberg, helveticat] = await Promise.allSettled([
    searchOpenLibrary(params, signal),
    params.freeOnly ? Promise.resolve([]) : searchDnb(params, signal),
    searchGutenberg(params, signal),
    params.freeOnly ? Promise.resolve([]) : searchHelveticat(params, signal),
  ])
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  // A catalogue that is not asked counts as answered, so for Romansh three of them have to fail.
  if (openLibrary.status === 'rejected' && dnb.status === 'rejected' && (params.language === 'roh' ? helveticat : gutenberg).status === 'rejected') {
    throw openLibrary.reason
  }

  const scored: Scored[] = []
  if (openLibrary.status === 'fulfilled') {
    // Open Library's own order already reflects relevance and popularity.
    openLibrary.value.forEach((book, i) => scored.push({ book, score: textScore(book, params) + Math.max(0, 12 - i / 2) }))
  }
  for (const catalogue of [dnb, helveticat]) {
    if (catalogue.status !== 'fulfilled') continue
    for (const { book, editions } of catalogue.value) {
      scored.push({ book, score: textScore(book, params) + Math.min(editions, 10) * 1.2 })
    }
  }
  if (gutenberg.status === 'fulfilled') {
    gutenberg.value.forEach((book, i) => scored.push({ book, score: textScore(book, params) + Math.max(0, 6 - i / 4) + (params.freeOnly ? 4 : 0) }))
  }
  scored.sort((a, b) => b.score - a.score)

  const byTitle = new Map<string, number>()
  // Main title (before ':' or '(') -> the one result with that subtitle-less title, or -1 when several differ.
  const byMainTitle = new Map<string, number>()
  const byIsbn = new Map<string, number>()
  const result: Book[] = []
  for (const { book } of scored) {
    const keys = titleKeys(book)
    let index = book.isbn ? byIsbn.get(book.isbn) : undefined
    if (index === undefined && keys) {
      // "Faust" and "Faust: Eine Tragödie" are one work; "Star Wars: A" and "Star Wars: B" are not.
      index = byTitle.get(keys.full) ?? (keys.main === keys.full ? byMainTitle.get(keys.full) : byTitle.get(keys.main))
      if (index === -1) index = undefined
    }
    if (index !== undefined) {
      result[index] = mergeInto(result[index], book)
      const isbn = result[index].isbn
      if (isbn && !byIsbn.has(isbn)) byIsbn.set(isbn, index)
      continue
    }
    index = result.length
    result.push(book)
    if (book.isbn) byIsbn.set(book.isbn, index)
    if (keys) {
      byTitle.set(keys.full, index)
      if (keys.main !== keys.full) byMainTitle.set(keys.main, byMainTitle.has(keys.main) ? -1 : index)
    }
  }
  const filtered = result.filter((b) => (!params.freeOnly || b.freeToRead) && (params.field === 'isbn' || !hasCyrillic(b.title)))
  return filtered.slice(0, 60).map(latinBook)
}
