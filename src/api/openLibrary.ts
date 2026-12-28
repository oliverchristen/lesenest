import { hasCyrillic, latinBook, toLatin } from '../library/script'
import { isInBookLanguage } from '../library/textLanguage'
import type { Book } from '../types'

const BASE = 'https://openlibrary.org'
const FIELDS = [
  'key', 'title', 'author_name', 'first_publish_year', 'cover_i', 'isbn',
  'subject', 'language', 'ebook_access', 'ia', 'number_of_pages_median',
  'editions', 'editions.key', 'editions.title', 'editions.isbn', 'editions.cover_i', 'editions.language',
  'editions.ebook_access', 'editions.ia',
].join(',')

/** Open Library picks the edition in this language, so titles and covers come out in German. */
const EDITION_LANG: Record<string, string> = { ger: 'de', eng: 'en', fre: 'fr', ita: 'it' }

/** 'isbn' is used by the barcode scanner and when an ISBN is typed into the search field. */
export type SearchField = 'all' | 'title' | 'author' | 'genre' | 'isbn'
export type LanguageFilter = 'ger' | 'eng' | 'fre' | 'ita' | 'roh' | 'any'

export interface SearchParams {
  text: string
  field: SearchField
  freeOnly: boolean
  language: LanguageFilter
  limit?: number
  /** Open Library's order; 'rating' puts well-liked books first (default: relevance). */
  sort?: 'rating'
}

/**
 * Whether an edition in these languages passes the filter. Usually its first language decides. Romansh books are
 * often printed bilingually with the other language listed first, so there any of the languages counts.
 */
export function matchesLanguage(languages: string[], filter: LanguageFilter): boolean {
  if (filter === 'any' || !languages.length) return true
  return filter === 'roh' ? languages.includes('roh') : languages[0] === filter
}

interface SearchDoc {
  key: string
  title: string
  author_name?: string[]
  first_publish_year?: number
  cover_i?: number
  isbn?: string[]
  subject?: string[]
  language?: string[]
  ebook_access?: string
  ia?: string[]
  number_of_pages_median?: number
  editions?: { docs: { key?: string; title?: string; isbn?: string[]; cover_i?: number; language?: string[]; ebook_access?: string; ia?: string[] }[] }
}

function pickIsbn(isbns?: string[]): string | undefined {
  if (!isbns?.length) return undefined
  return isbns.find((i) => i.length === 13 && (i.startsWith('9783') || i.startsWith('9780'))) ??
    isbns.find((i) => i.length === 13) ?? isbns[0]
}

/**
 * Catalogue notes that are not part of the title: «[microform]», «[electronic resource]», «(German Edition)»,
 * a trailing full stop.
 */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*\((German|English|French|Italian|Spanish|Kindle)( Kindle)? Edition\)\s*$/i, '')
    .replace(/[.\s]+$/, '')
    .trim() || title
}

function toBook(doc: SearchDoc, filter: LanguageFilter): Book {
  const edition = doc.editions?.docs[0]
  const editionLanguage = filter === 'roh' && edition?.language?.includes('roh') ? 'roh' : edition?.language?.[0]
  // Without its own cover the edition gets the work's, which for a Russian work is likely lettered in Cyrillic.
  const workCover = edition && hasCyrillic(doc.title) ? undefined : doc.cover_i
  return latinBook({
    id: doc.key,
    title: cleanTitle(edition?.title ?? doc.title),
    authors: doc.author_name ?? [],
    year: doc.first_publish_year,
    // With an edition, only its own ISBN counts: the work's list mixes in other languages.
    isbn: edition ? pickIsbn(edition.isbn) : pickIsbn(doc.isbn),
    coverId: edition?.cover_i ?? workCover,
    subjects: (doc.subject ?? []).slice(0, 40),
    language: editionLanguage ?? (doc.language?.length === 1 ? doc.language[0] : undefined),
    languages: doc.language ?? [],
    pages: doc.number_of_pages_median,
    editionId: edition?.key,
    // Free to read only if the shown edition itself is free: a free English scan does not count for a German edition.
    freeToRead: (edition ? edition.ebook_access : doc.ebook_access) === 'public',
    archiveId: edition ? edition.ia?.[0] : doc.ia?.[0],
  })
}

export async function searchOpenLibrary(params: SearchParams, signal?: AbortSignal): Promise<Book[]> {
  const query = new URLSearchParams({ fields: FIELDS, limit: String(params.limit ?? 40) })
  const text = params.text.trim()
  if (params.field === 'title') query.set('title', text)
  else if (params.field === 'author') query.set('author', text)
  else if (params.field === 'genre') query.set('subject', text)
  else if (params.field === 'isbn') query.set('isbn', text)
  else query.set('q', text)
  // A scanned book is the edition it is, whatever the language filter says.
  if (params.language !== 'any' && params.field !== 'isbn') {
    if (params.language === 'roh') {
      // Open Library's 'lang' does not know Romansh; as part of the query the language also picks the edition.
      query.set('q', `${query.get('q') ?? ''} language:roh`.trim())
    } else {
      query.set('language', params.language)
      query.set('lang', EDITION_LANG[params.language])
    }
  }
  if (params.freeOnly) query.set('has_fulltext', 'true')
  if (params.sort) query.set('sort', params.sort)

  const response = await fetch(`${BASE}/search.json?${query}`, { signal })
  if (!response.ok) throw new Error(`Search failed: ${response.status}`)
  const data = (await response.json()) as { docs: SearchDoc[] }
  // Open Library's language filter matches any listed language, and a translation also lists the
  // language it was translated from: an English "Heidi" passes as German. The edition's first language is its own.
  const language = params.field === 'isbn' ? 'any' : params.language
  // A Cyrillic title means there is no edition in a language the app offers. A scanned book is still shown, in Latin letters.
  const docs = params.field === 'isbn' ? data.docs : data.docs.filter((doc) => !hasCyrillic(doc.editions?.docs[0]?.title ?? doc.title))
  const books = docs.map((doc) => toBook(doc, language)).filter((b) => matchesLanguage(b.language ? [b.language] : [], language))
  return params.freeOnly ? books.filter((b) => b.freeToRead) : books
}

/** A subject the way Open Library indexes it: «Fiction, fantasy, general» is 'fiction_fantasy_general'. */
export function subjectKey(subject: string): string {
  return subject.toLowerCase().replace(/[;/?:@&=+$,"\\]/g, '').trim().replace(/\s/g, '_')
}

/** What is needed to compare a catalogue book with others. */
export interface ComparableWork {
  id: string
  /** The work's title, often the original one. */
  title: string
  authors: string[]
  /** All its subjects, as subjectKey writes them. */
  subjects: string[]
  /** How many Open Library readers have it on a list: a sign of how well known it is. */
  readers: number
}

/** Waiting times before a failed request is sent again: Open Library is often overloaded for a moment. */
const RETRY_MS = [800, 2500]
/** Some requests hang for ten seconds and more, while the same one sent again is answered at once. The last try waits. */
const HANGS_AFTER_MS = 5000

async function searchDocs<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController()
    const stop = () => controller.abort()
    signal?.addEventListener('abort', stop)
    const timer = attempt < RETRY_MS.length ? setTimeout(stop, HANGS_AFTER_MS) : undefined
    try {
      const response = await fetch(`${BASE}/search.json?${new URLSearchParams(params)}`, { signal: controller.signal })
      if (response.ok) return ((await response.json()) as { docs: T[] }).docs
      throw new Error(`Search failed: ${response.status}`)
    } catch (error) {
      if (signal?.aborted || attempt >= RETRY_MS.length) throw error
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]))
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
    }
  }
}

/** Without editions and ISBNs, which make Open Library's answer several times slower. */
async function searchComparable(query: string, limit: number, sort?: 'readinglog', signal?: AbortSignal): Promise<ComparableWork[]> {
  const docs = await searchDocs<{ key: string; title: string; author_name?: string[]; subject_key?: string[]; readinglog_count?: number }>(
    { q: query, fields: 'key,title,author_name,subject_key,readinglog_count', limit: String(limit), ...(sort ? { sort } : {}) }, signal)
  return docs.map((d) => ({ id: d.key, title: d.title, authors: d.author_name ?? [], subjects: d.subject_key ?? [], readers: d.readinglog_count ?? 0 }))
}

/** Works with an edition in a language that share at least one of the subjects (see subjectKey): the closest or the best known first. */
export function searchBySubjects(subjects: string[], language: LanguageFilter, sort?: 'readinglog', signal?: AbortSignal): Promise<ComparableWork[]> {
  return searchComparable(`subject_key:(${subjects.map((s) => `"${s}"`).join(' OR ')}) AND language:${language}`, 100, sort, signal)
}

const words = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The works a title and an author's name lead to, for a book that comes with few subjects of its own. */
export function searchWorks(title: string, author: string, signal?: AbortSignal): Promise<ComparableWork[]> {
  return searchComparable(words(`${title} ${author}`), 5, undefined, signal)
}

export function searchByAuthor(author: string, language: LanguageFilter, signal?: AbortSignal): Promise<ComparableWork[]> {
  return searchComparable(`author:"${words(author)}" AND language:${language}`, 30, 'readinglog', signal)
}

/**
 * Works with an edition in a language, by one of their titles and the author's last name each. All in one request;
 * which work belongs to which title is for the caller to tell.
 */
export function searchTitles(wanted: { titles: string[]; surname: string }[], language: LanguageFilter, signal?: AbortSignal): Promise<ComparableWork[]> {
  const clauses = wanted.map(({ titles, surname }) => {
    const byTitle = [...new Set(titles.map(words))].flatMap((t) => [`title:"${t}"`, `alternative_title:"${t}"`])
    return `(author:"${words(surname)}" AND (${byTitle.join(' OR ')}))`
  })
  return searchComparable(`(${clauses.join(' OR ')}) AND language:${language}`, 60, 'readinglog', signal)
}

/** The books of some works, each in its edition in the language, in the order of the ids. */
export async function loadWorks(ids: string[], language: LanguageFilter, signal?: AbortSignal): Promise<Book[]> {
  if (!ids.length) return []
  const docs = await searchDocs<SearchDoc>({
    q: `key:(${ids.map((id) => `"${id}"`).join(' OR ')}) AND language:${language}`, fields: FIELDS, limit: String(ids.length),
    ...(EDITION_LANG[language] ? { lang: EDITION_LANG[language] } : {}),
  }, signal)
  const byId = new Map(docs.map((doc) => [doc.key, doc]))
  return ids.flatMap((id) => {
    const doc = byId.get(id)
    return doc && !hasCyrillic(doc.editions?.docs[0]?.title ?? doc.title) ? [toBook(doc, language)] : []
  })
}

/** The median page count over a work's editions. */
export async function openLibraryPageCount(workKey: string, signal?: AbortSignal): Promise<number | undefined> {
  const query = new URLSearchParams({ q: `key:"${workKey}"`, fields: 'key,number_of_pages_median', limit: '1' })
  const response = await fetch(`${BASE}/search.json?${query}`, { signal })
  if (!response.ok) throw new Error(`Lookup failed: ${response.status}`)
  const data = (await response.json()) as { docs: SearchDoc[] }
  return data.docs[0]?.number_of_pages_median || undefined
}

export interface Description {
  text: string
  /** True when the text comes from the work, which is often in the original language. */
  fromWork: boolean
  /** True when the text is in another language than the book: it is not shown as it is. */
  foreign?: boolean
}

interface DescriptionRecord {
  description?: string | { value: string }
}

function descriptionText(record: DescriptionRecord | undefined): string | null {
  const d = record?.description
  if (!d) return null
  const text = stripMarkdown(typeof d === 'string' ? d : d.value)
  // A Russian text counts as none; a Russian word in another text is written in Latin letters.
  const cyrillic = text.match(/\p{Script=Cyrillic}/gu)?.length ?? 0
  return cyrillic * 2 > (text.match(/\p{L}/gu)?.length ?? 0) ? null : toLatin(text)
}

async function readDescription(path: string, signal?: AbortSignal): Promise<string | null> {
  const response = await fetch(`${BASE}${path}.json`, { signal })
  return response.ok ? descriptionText((await response.json()) as DescriptionRecord) : null
}

/** The first text in the book's language; without one the first of all, marked as foreign. */
function pickDescription(book: Book, texts: Description[]): Description | null {
  const fitting = texts.find((d) => isInBookLanguage(d.text, book.language))
  return fitting ?? (texts.length ? { ...texts[0], foreign: true } : null)
}

/** Records asked for in one request. */
const BATCH = 50

/** The Open Library books that have a text in their own language, found with a few requests for all of them. */
export async function withOwnText(books: Book[], signal?: AbortSignal): Promise<Book[]> {
  const batches = Array.from({ length: Math.ceil(books.length / BATCH) }, (_, i) => books.slice(i * BATCH, (i + 1) * BATCH))
  const checked = await Promise.all(batches.map(async (batch) => {
    const keys = [...new Set(batch.flatMap((b) => (b.editionId ? [b.editionId, b.id] : [b.id])))]
    const response = await fetch(`${BASE}/api/get_many?${new URLSearchParams({ keys: JSON.stringify(keys) })}`, { signal })
    if (!response.ok) throw new Error(`Descriptions failed: ${response.status}`)
    const { result } = (await response.json()) as { result: Record<string, DescriptionRecord | undefined> }
    return batch.filter((book) => [book.editionId, book.id].some((key) => {
      const text = key ? descriptionText(result[key]) : null
      return text !== null && isInBookLanguage(text, book.language)
    }))
  }))
  return checked.flat()
}

/** Descriptions often contain Markdown; show them as plain text. */
function stripMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__|\*|_)(\S[^*_]*?)\1/g, '$2')
    .replace(/^\s*\(?(Source|Quelle):.*$/gim, '')
    .replace(/-{3,}/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** A text in the book's language, from the shown edition or else the work. */
export async function fetchDescription(book: Book, signal?: AbortSignal): Promise<Description | null> {
  if (book.source === 'gutenberg') return null
  if (book.source === 'dnb' || book.source === 'helveticat') {
    // The library catalogues have no blurbs; Open Library may know the edition by its ISBN.
    const text = book.isbn ? await readDescription(`/isbn/${book.isbn}`, signal) : null
    return pickDescription(book, text ? [{ text, fromWork: false }] : [])
  }
  const own = book.editionId ? await readDescription(book.editionId, signal) : null
  if (own && isInBookLanguage(own, book.language)) return { text: own, fromWork: false }
  const text = await readDescription(book.id, signal)
  return pickDescription(book, [
    ...(own ? [{ text: own, fromWork: false }] : []),
    ...(text ? [{ text, fromWork: Boolean(book.editionId) }] : []),
  ])
}

const descriptionKey = (book: Book) => `${book.source ?? 'openlibrary'}|${book.id}|${book.editionId ?? ''}|${book.isbn ?? ''}`
/** Descriptions asked for in this visit, so the details open with the text already there. */
const descriptions = new Map<string, Promise<Description | null>>()
const knownDescriptions = new Map<string, Description | null>()
/** Enough for a few result lists; the oldest are forgotten first. */
const KEEP_DESCRIPTIONS = 200
/** Open Library is asked for at most this many descriptions at once while prefetching. */
const PREFETCH_AT_ONCE = 3
/** Books further back in the queue are dropped: the reader has moved on. */
const PREFETCH_WAITING = 30
let prefetchQueue: Book[] = []
let prefetching = 0

/** The book's description, fetched once per visit and shared by every caller. */
export function loadDescription(book: Book): Promise<Description | null> {
  const key = descriptionKey(book)
  let pending = descriptions.get(key)
  if (!pending) {
    pending = fetchDescription(book).then(
      (description) => {
        knownDescriptions.set(key, description)
        return description
      },
      (error: unknown) => {
        // A failed request (offline, rate limit) is tried again next time.
        descriptions.delete(key)
        throw error
      },
    )
    descriptions.set(key, pending)
    if (descriptions.size > KEEP_DESCRIPTIONS) {
      const oldest = descriptions.keys().next().value as string
      descriptions.delete(oldest)
      knownDescriptions.delete(oldest)
    }
  }
  return pending
}

/** The description if it has already arrived (null: the book has none), undefined while unknown. */
export function knownDescription(book: Book): Description | null | undefined {
  return knownDescriptions.get(descriptionKey(book))
}

/** Large covers loaded ahead, kept so the browser holds them ready; the oldest are let go first. */
const preloadedCovers = new Map<string, HTMLImageElement>()
const KEEP_COVERS = 40

/** Loads the large cover the details show, so it appears at once when they open. */
function preloadCover(book: Book): void {
  const url = coverUrl(book.coverId, 'L') ?? book.coverImage
  if (!url || preloadedCovers.has(url) || typeof Image === 'undefined') return
  const image = new Image()
  image.decoding = 'async'
  image.src = url
  preloadedCovers.set(url, image)
  if (preloadedCovers.size > KEEP_COVERS) preloadedCovers.delete(preloadedCovers.keys().next().value as string)
}

const isPrefetched = (book: Book) => {
  const url = coverUrl(book.coverId, 'L') ?? book.coverImage
  return descriptions.has(descriptionKey(book)) && (!url || preloadedCovers.has(url))
}

/**
 * Starts fetching what the details of a book show (its description and large cover) for books the
 * reader is likely to open next, a few at a time. The latest list goes first: what came on screen
 * last matters most.
 */
export function prefetchDetails(books: Book[]): void {
  const fresh = books.filter((b) => !isPrefetched(b))
  const keys = new Set(fresh.map(descriptionKey))
  prefetchQueue = [...fresh, ...prefetchQueue.filter((b) => !keys.has(descriptionKey(b)))].slice(0, PREFETCH_WAITING)
  pumpPrefetch()
}

function pumpPrefetch(): void {
  while (prefetching < PREFETCH_AT_ONCE && prefetchQueue.length) {
    const book = prefetchQueue.shift()!
    preloadCover(book)
    if (descriptions.has(descriptionKey(book))) continue
    prefetching += 1
    loadDescription(book)
      .catch(() => undefined)
      .finally(() => {
        prefetching -= 1
        pumpPrefetch()
      })
  }
}

export function coverUrl(coverId: number | undefined, size: 'S' | 'M' | 'L' = 'M'): string | null {
  return coverId ? `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg` : null
}

export function readUrl(book: Book): string | null {
  if (!book.freeToRead) return null
  if (book.readLink) return book.readLink
  // Project Gutenberg texts mirrored on archive.org ('…12345gut') have no page viewer there.
  const gutenberg = book.archiveId?.match(/(\d+)gut$/)
  if (gutenberg) return `https://www.gutenberg.org/ebooks/${gutenberg[1]}.html.images`
  if (book.archiveId) return `https://archive.org/details/${book.archiveId}/mode/2up`
  return `${BASE}${book.editionId ?? book.id}`
}

export function shopUrls(book: Book): { galaxus: string; orellFuessli: string } {
  const byTitle = encodeURIComponent(book.title)
  const byIsbn = book.isbn ? encodeURIComponent(book.isbn) : encodeURIComponent(`${book.title} ${book.authors[0] ?? ''}`.trim())
  return {
    // Galaxus finds books best by title alone; ISBN or added author names miss.
    galaxus: `https://www.galaxus.ch/search?q=${byTitle}`,
    orellFuessli: `https://www.orellfuessli.ch/suche?sq=${byIsbn}`,
  }
}
