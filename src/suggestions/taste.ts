import type { LanguageFilter } from '../api/openLibrary'
import { STUDY_GUIDE, normalize } from '../api/search'
import type { Book, LibraryBook } from '../types'

/** From this many books on, the row follows the reader's taste; below it shows free classics. */
export const PERSONAL_FROM = 3

/**
 * Child protection: books whose subjects or title point to sexual or explicit content are never suggested,
 * by any route. Deliberately broad; a missed good book costs less than a wrong one shown to a child.
 */
const UNSUITABLE = /erot|porn|\bsex|bdsm|hentai|nsfw|\bgore\b|explicit|adult (fiction|content|comics?)|for adults only|nur für erwachsene|fetish|nudity|nackt/i

export function isUnsuitable(book: Pick<Book, 'title' | 'subjects'>): boolean {
  return UNSUITABLE.test(book.title) || book.subjects.some((s) => UNSUITABLE.test(s))
}

/** Subjects that say nothing about taste: formats, library tags, lists, reading levels. */
const GENERIC_SUBJECT = /^(fiction|fiction, general|general|novel|novels|roman|romans|romane|literature|literatur|accessible book|protected daisy|in library|lending library|large type books|open library staff picks|internet archive wishlist|long now manual for civilization|english fiction|german fiction|american fiction|french fiction|italian fiction|fiction in english|translations?.*|.*language materials.*|reading level.*|nyt:.*|new york times.*|.*bestseller.*|.*award.*|.*, general|belletristik|erzählende literatur|textual|ebooks?)$/i

export interface TasteProfile {
  /** Favourite authors, most important first. */
  authors: string[]
  /** Telling subjects, most important first. */
  subjects: string[]
  /** The language most of the books are in, as a search filter. */
  language: LanguageFilter
}

const UI_TO_FILTER: Record<string, LanguageFilter> = { de: 'ger', en: 'eng', fr: 'fre', it: 'ita', rm: 'ger' }
const FILTERS: LanguageFilter[] = ['ger', 'eng', 'fre', 'ita']

export function languageForUi(uiLanguage: string): LanguageFilter {
  return UI_TO_FILTER[uiLanguage] ?? 'ger'
}

/** How much the reader's stars change a book's say: a book they disliked hardly counts. */
const RATING_FACTOR = [1, 0.2, 0.5, 1, 1.3, 1.6]

/** Read or being read says more about taste than a book merely kept; so do the reader's stars. */
function weight(book: LibraryBook): number {
  const base = book.status === 'read' || book.status === 'reading' ? 2 : book.status === 'wantToRead' ? 1.5 : 1
  return base * (RATING_FACTOR[book.rating ?? 0] ?? 1)
}

function top(counts: Map<string, { score: number; order: number }>, n: number): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1].score - a[1].score || a[1].order - b[1].order)
    .slice(0, n)
    .map(([key]) => key)
}

/** Sums up what the library says about the reader: authors, subjects and language. */
export function tasteProfile(books: LibraryBook[], uiLanguage: string): TasteProfile {
  const authors = new Map<string, { score: number; order: number }>()
  const subjects = new Map<string, { score: number; order: number }>()
  const languages = new Map<string, number>()
  // Newest first, so ties go to what the reader added lately.
  const newest = [...books].sort((a, b) => b.addedAt.localeCompare(a.addedAt))
  newest.forEach((book, order) => {
    const w = weight(book)
    for (const author of book.authors.slice(0, 2)) {
      const entry = authors.get(author) ?? { score: 0, order }
      entry.score += w
      authors.set(author, entry)
    }
    const seen = new Set<string>()
    for (const raw of book.subjects.slice(0, 15)) {
      const subject = raw.trim().toLowerCase()
      if (!subject || subject.length > 40 || GENERIC_SUBJECT.test(subject) || UNSUITABLE.test(subject) || seen.has(subject)) continue
      seen.add(subject)
      const entry = subjects.get(subject) ?? { score: 0, order }
      entry.score += w
      subjects.set(subject, entry)
    }
    if (book.language) languages.set(book.language, (languages.get(book.language) ?? 0) + 1)
  })
  const [mainLanguage] = [...languages.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
  return {
    authors: top(authors, 3),
    subjects: top(subjects, 3),
    language: FILTERS.includes(mainLanguage as LanguageFilter) ? (mainLanguage as LanguageFilter) : languageForUi(uiLanguage),
  }
}

/** Title plus author surname: finds the same work under another id or edition. */
export function workKey(book: Pick<Book, 'title' | 'authors'>): string {
  const surname = normalize(book.authors[0] ?? '').split(' ').pop() ?? ''
  return `${normalize(book.title.replace(/\s*[:(].*$/, ''))}|${surname}`
}

const MAX_PER_AUTHOR = 2

/**
 * Orders candidate books by how well they fit the profile, and drops what the reader already has,
 * what is unsuitable and study guides. At most two books per author keep the row varied.
 */
export function rankSuggestions(candidates: Book[], library: Book[], profile: Pick<TasteProfile, 'authors' | 'subjects'>, limit = 12): Book[] {
  const owned = new Set(library.map((b) => b.id))
  const ownedWorks = new Set(library.map(workKey))
  const authors = profile.authors.map((a) => a.toLowerCase())
  const subjects = profile.subjects
  const scored = new Map<string, { book: Book; score: number }>()
  candidates.forEach((book, i) => {
    if (owned.has(book.id) || ownedWorks.has(workKey(book))) return
    if (!book.authors.length || isUnsuitable(book) || STUDY_GUIDE.test(book.title) || book.title.length > 80) return
    const bookSubjects = book.subjects.map((s) => s.toLowerCase())
    let score = 0
    for (const author of book.authors) {
      const index = authors.indexOf(author.toLowerCase())
      if (index >= 0) score += 6 - index
    }
    score += subjects.filter((s) => bookSubjects.includes(s)).length * 2
    if (book.coverId || book.coverImage) score += 2
    // Earlier in a catalogue's list means more relevant or better liked there.
    score -= i / 100
    const key = workKey(book)
    const previous = scored.get(key)
    if (!previous || previous.score < score) scored.set(key, { book, score })
  })
  const perAuthor = new Map<string, number>()
  const result: Book[] = []
  for (const { book } of [...scored.values()].sort((a, b) => b.score - a.score)) {
    const author = book.authors[0].toLowerCase()
    const count = perAuthor.get(author) ?? 0
    if (count >= MAX_PER_AUTHOR) continue
    perAuthor.set(author, count + 1)
    result.push(book)
    if (result.length >= limit) break
  }
  return result
}

/** Changes when books come or go, so the suggestions are worked out again. */
export function libraryFingerprint(books: Book[]): string {
  const ids = books.map((b) => b.id).sort().join('\n')
  let hash = 0
  for (let i = 0; i < ids.length; i++) hash = (Math.imul(hash, 31) + ids.charCodeAt(i)) | 0
  return `${books.length}:${(hash >>> 0).toString(36)}`
}
