import { searchOpenLibrary, type LanguageFilter } from '../api/openLibrary'
import type { Book, LibraryBook } from '../types'
import { PERSONAL_FROM, isUnsuitable, rankSuggestions, tasteProfile, workKey } from './taste'

/** Most results asked for in one search. */
const MAX_LIMIT = 100

export interface Suggestions {
  kind: 'personal' | 'classics'
  books: Book[]
}

/**
 * Suggestions from Open Library, for everyone: with a few books, more by the favourite authors and on the
 * favourite subjects; before that, well-liked classics in the reader's language that are free to read.
 * Only author names and subjects go out, as anonymous catalogue searches from the browser.
 * Works in `skip` (see workKey) are left out. The more there are, the further down the catalogue's lists it looks.
 */
export async function suggestFromOpenLibrary(library: LibraryBook[], uiLanguage: string, signal?: AbortSignal, skip: Set<string> = new Set()): Promise<Suggestions> {
  const profile = tasteProfile(library, uiLanguage)
  if (library.length < PERSONAL_FROM || (!profile.authors.length && !profile.subjects.length)) {
    return { kind: 'classics', books: await classics(library, profile.language, skip, signal) }
  }
  const searches = [
    ...profile.authors.map((text) => searchOpenLibrary({ text, field: 'author', freeOnly: false, language: profile.language, limit: Math.min(10 + skip.size, 50) }, signal)),
    ...profile.subjects.map((text) => searchOpenLibrary({ text, field: 'genre', freeOnly: false, language: profile.language, limit: Math.min(20 + skip.size, MAX_LIMIT), sort: 'rating' }, signal)),
  ]
  const results = await Promise.allSettled(searches)
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason
  // Interleave the lists, so every search gets a fair share of the early places.
  const lists = results.map((r) => (r.status === 'fulfilled' ? r.value : []))
  const candidates: Book[] = []
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) for (const list of lists) if (list[i]) candidates.push(list[i])
  const books = rankSuggestions(candidates.filter((b) => !skip.has(workKey(b))), library, profile)
  // A library whose authors and subjects find nothing new still gets something to read.
  return books.length >= 4 ? { kind: 'personal', books } : { kind: 'classics', books: await classics(library, profile.language, skip, signal) }
}

async function classics(library: LibraryBook[], language: LanguageFilter, skip: Set<string>, signal?: AbortSignal): Promise<Book[]> {
  const books = await searchOpenLibrary({ text: 'classic literature', field: 'genre', freeOnly: true, language, limit: Math.min(40 + skip.size, MAX_LIMIT), sort: 'rating' }, signal)
  const owned = new Set(library.map(workKey))
  const seen = new Set<string>()
  return books
    .filter((b) => {
      const key = workKey(b)
      if (owned.has(key) || skip.has(key) || seen.has(key) || isUnsuitable(b) || b.title.length > 60 || !b.authors.length) return false
      seen.add(key)
      return true
    })
    .slice(0, 12)
}

/** Finds the catalogue record for a title the AI suggested, preferring an edition in the reader's language. */
export async function findSuggestedBook(title: string, author: string, language: LanguageFilter, signal?: AbortSignal): Promise<Book | null> {
  const surname = author.toLowerCase().split(/\s+/).pop() ?? ''
  const matches = (b: Book) => !surname || b.authors.some((a) => a.toLowerCase().includes(surname))
  for (const lang of [language, 'any'] as LanguageFilter[]) {
    const books = await searchOpenLibrary({ text: `${title} ${author}`.trim(), field: 'all', freeOnly: false, language: lang, limit: 5 }, signal)
    const book = books.find(matches)
    if (book) return book
  }
  return null
}
