import { findGermanBlurb } from '../api/blurb'
import { searchOpenLibrary, withOwnText, type LanguageFilter } from '../api/openLibrary'
import { isLatinScript } from '../library/script'
import type { Book, LibraryBook } from '../types'
import { PERSONAL_FROM, isUnsuitable, rankSuggestions, tasteProfile, workKey } from './taste'

/** Most books whose texts are looked up for one round. */
const MAX_CHECKED = 150
/** Most results asked for in one search. */
const MAX_LIMIT = 100

/**
 * Only books the reader can read are suggested: the edition shown is in their language or in English, and title
 * and author are in Latin letters. Without such an edition Open Library gives the work's original title and no language.
 */
export function isReadable(book: Book, language: LanguageFilter): boolean {
  return (book.language === language || book.language === 'eng') && isLatinScript(book.title) && isLatinScript(book.authors[0] ?? '')
}

export interface Suggestions {
  kind: 'personal' | 'classics'
  books: Book[]
}

/**
 * Suggestions from Open Library, for everyone: with a few books, more by the favourite authors and on the
 * favourite subjects; before that, well-liked books in the reader's language, free classics first.
 * Only books with a text in their own language are suggested.
 * Only author names and subjects go out, as anonymous catalogue searches from the browser.
 * Works in `skip` (see workKey) are left out.
 */
export async function suggestFromOpenLibrary(library: LibraryBook[], uiLanguage: string, signal?: AbortSignal, skip: Set<string> = new Set()): Promise<Suggestions> {
  const profile = tasteProfile(library, uiLanguage)
  if (library.length < PERSONAL_FROM || (!profile.authors.length && !profile.subjects.length)) {
    return { kind: 'classics', books: await classics(library, profile.language, skip, signal) }
  }
  const searches = [
    ...profile.authors.map((text) => searchOpenLibrary({ text, field: 'author', freeOnly: false, language: profile.language, limit: 50 }, signal)),
    ...profile.subjects.map((text) => searchOpenLibrary({ text, field: 'genre', freeOnly: false, language: profile.language, limit: MAX_LIMIT, sort: 'rating' }, signal)),
  ]
  const results = await Promise.allSettled(searches)
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason
  // Interleave the lists, so every search gets a fair share of the early places.
  const lists = results.map((r) => (r.status === 'fulfilled' ? r.value : []))
  const candidates: Book[] = []
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) for (const list of lists) if (list[i]) candidates.push(list[i])
  const owned = new Set(library.map(workKey))
  const readable = distinct(candidates, (b) => isReadable(b, profile.language) && !skip.has(workKey(b)) && !owned.has(workKey(b)))
  const books = rankSuggestions(await withOwnText(readable.slice(0, MAX_CHECKED), signal), library, profile)
  // A library whose authors and subjects find nothing new still gets something to read.
  return books.length >= 4 ? { kind: 'personal', books } : { kind: 'classics', books: await classics(library, profile.language, skip, signal) }
}

/** The books that pass, each work once. */
function distinct(books: Book[], passes: (book: Book) => boolean): Book[] {
  const seen = new Set<string>()
  return books.filter((b) => {
    const key = workKey(b)
    if (seen.has(key) || !passes(b)) return false
    seen.add(key)
    return true
  })
}

async function classics(library: LibraryBook[], language: LanguageFilter, skip: Set<string>, signal?: AbortSignal): Promise<Book[]> {
  const common = { field: 'genre', language, limit: MAX_LIMIT, sort: 'rating' } as const
  // Few free classics have a text in German, French or Italian, so other well-liked books follow them.
  const results = await Promise.allSettled([
    searchOpenLibrary({ ...common, text: 'classic literature', freeOnly: true }, signal),
    searchOpenLibrary({ ...common, text: 'literature', freeOnly: false }, signal),
    searchOpenLibrary({ ...common, text: 'fiction', freeOnly: false }, signal),
  ])
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason
  const owned = new Set(library.map(workKey))
  const books = distinct(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])), (b) =>
    isReadable(b, language) && !owned.has(workKey(b)) && !skip.has(workKey(b)) && !isUnsuitable(b) && b.title.length <= 60 && b.authors.length > 0)
  return (await withOwnText(books.slice(0, MAX_CHECKED), signal)).slice(0, 12)
}

/**
 * Whether there is a text in the book's language: at Open Library, or the publisher's German one that the
 * details link to. The second look costs a request per book, so only the few books the AI names get it.
 */
export async function hasOwnText(book: Book, signal?: AbortSignal): Promise<boolean> {
  if ((await withOwnText([book], signal)).length) return true
  return book.language === 'ger' && (await findGermanBlurb(book, signal)) !== null
}

/** Finds the catalogue record for a title the AI suggested; an English edition when there is none in the reader's language. */
export async function findSuggestedBook(title: string, author: string, language: LanguageFilter, signal?: AbortSignal): Promise<Book | null> {
  const surname = author.toLowerCase().split(/\s+/).pop() ?? ''
  const matches = (b: Book) => !surname || b.authors.some((a) => a.toLowerCase().includes(surname))
  for (const lang of new Set<LanguageFilter>([language, 'eng'])) {
    const books = await searchOpenLibrary({ text: `${title} ${author}`.trim(), field: 'all', freeOnly: false, language: lang, limit: 5 }, signal)
    const book = books.find((b) => isReadable(b, language) && matches(b))
    if (book) return book
  }
  return null
}
