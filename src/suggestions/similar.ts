import { findGermanBlurb } from '../api/blurb'
import { searchBySubjects, searchOpenLibrary, searchWorks, subjectKey, withOwnText, type LanguageFilter, type RatedBook } from '../api/openLibrary'
import { STUDY_GUIDE, normalize } from '../api/search'
import { CATEGORIES } from '../library/categories'
import { latinName } from '../library/script'
import type { Book } from '../types'
import { isReadable } from './openLibrary'
import { isUnsuitable, languageForUi, workKey } from './taste'

/** Most books in the row, and the fewest worth showing it for. */
export const MAX_SIMILAR = 6
export const MIN_SIMILAR = 2
const MAX_PER_AUTHOR = 2
/** Subjects compared: more make the search address too long and add little. */
const MAX_SUBJECTS = 20
/** With fewer telling subjects than this, the catalogue's main record of the work is looked up. */
const ENOUGH_SUBJECTS = 4
/** Best matches whose texts are looked up; the row takes the first of them that have one. */
const MAX_CHECKED = 16
/** From this score on, books are alike enough by their subjects alone. */
const GOOD_SCORE = 8
/** Books few readers know are mostly odd records: reprints, school editions, single parts. */
const MIN_READERS = 15

/** Subjects that say nothing about what a book is like: formats, languages, school lists, broad themes. */
const VAGUE = new RegExp(`^(${[
  'general', 'novels?', 'roman(e|s|a)?', 'romans?_.*', 'novela', 'literature.*', 'literatur', 'literary', 'classics?', 'history', 'historia', 'histoire', 'geschichte',
  'ficci.n', 'fiction(_(general|historical|literary|classics|psychological|subjects))?', 'fiction__.*', '.*_general', 'general_.*', 'belletristi.*', 'fictional_works.*',
  '(english|german|american|french|italian|british|norwegian|swedish)_(fiction|literature)', '.*_literature', '.*in_literature', 'fiction_in_english', 'juvenile_(fiction|literature|works)', "children('s(_fiction)?)?", 'juvenile', "kid's", 'adult',
  '.*_language', '.*_\\((langue|language|lengua)\\)', '.*_language_.*', 'english', 'german', 'french', 'chinese', 'spanish', 'korean', 'englisch', 'deutsch', 'fran.ais', '.*_englisch', 'germans', 'germany',
  '.*translat.*', '.*traduc.*', '.*criticism.*', '.*critique.*', '.*interpreta.*', '.*readers.*', '.*textbook.*', '.*study_guide.*', 'lectures_et.*',
  '.*new_york_times.*', 'nyt.*', '.*bestseller.*', '.*award.*', '.*reviewed', '.*prize.*', 'open_syllabus.*', 'open_library.*', 'long_now.*', '.*wishlist.*', '.*staff_picks', '.*book_club.*', 'series.*', 'collection.*', '.*collections.*',
  'accessible_book', 'protected_daisy', 'in_library', 'lending_library', 'large_(type|print).*', 'e-?books?', 'books?', 'buch', 'hardcover', 'paperback', 'audio.*', 'braille', 'textual', 'manuscripts', '.*facsimiles', '.*specimens', '.*brockhaus.*', 'emoticons', 'coloring_books', 'anthology',
  'chapter_books', 'grades?_.*', '.*_year_old', 'reading_level.*', '.*_reading_program.*', 'activit.*', 'duan_pian.*', 'chang_pian.*', '.*short_stories.*', 'drama.*', '.*_plays', '.*motion_picture.*', '.*adaptations.*', 'comic_books_strips', 'comics__graphic_novels.*',
  'life', 'love', 'death', 'famil.*', 'frau', 'mord', 'murder', 'homicide', 'asesinato', 'travel', 'voyage', 'friendship', 'freundschaft', 'abenteuer', 'conduct_of_life', '[\\d.]+e?_?s?\\.?', '.*\\d{4}',
].join('|')})$`)

const isTelling = (key: string) => key.length > 2 && key.length < 45 && !/[()]{2}|--/.test(key) && !VAGUE.test(key)

/** The subjects that tell what a book is about, as Open Library indexes them. */
export function tellingSubjects(subjects: string[]): string[] {
  return [...new Set(subjects.map(subjectKey))].filter(isTelling).slice(0, MAX_SUBJECTS)
}

/** Too broad to compare by. */
const BROAD = new Set(['novel', 'nonfiction'])
/** Readers of these like more of the same, whatever the single book is about. */
const GENRE_FICTION = new Set(['crime', 'thriller', 'horror', 'fantasy', 'scienceFiction', 'comic'])
/** Young-adult romances are often tagged as juvenile fiction, too. */
const NOT_FOR_CHILDREN = ['horror', 'thriller', 'romance']

function genresOf(subjects: string[]): Set<string> {
  const text = subjects.join(' ').toLowerCase().replaceAll('_', ' ')
  return new Set(CATEGORIES.filter((c) => !BROAD.has(c.key) && c.keywords.some((k) => text.includes(k))).map((c) => c.key))
}

/** The last name, also of authors a catalogue lists as «Spyri, Johanna». */
const surname = (name: string | undefined) => normalize(latinName(name ?? '').replace(/^([^,]+),.*$/, '$1')).split(' ').pop() ?? ''

/**
 * Orders candidates by how much they are like the book, best first, and leaves out those too unlike it.
 * A shared subject counts the more the fewer candidates have it, and less in a book tagged with everything.
 */
export function rankSimilar(book: Pick<Book, 'title' | 'authors'>, subjects: string[], candidates: RatedBook[]): Book[] {
  const telling = tellingSubjects(subjects)
  const byId = new Map(candidates.map((c) => [c.book.id, { ...c, subjects: new Set(c.subjects) }]))
  const pool = [...byId.values()]
  const rarity = new Map(telling.map((s) => {
    const having = pool.filter((c) => c.subjects.has(s)).length
    return [s, having ? Math.min(Math.log(1 + pool.length / having), 4) : 0]
  }))
  const genres = genresOf(subjects)
  const author = surname(book.authors[0])
  const title = normalize(book.title)

  const scored = pool.flatMap((c) => {
    const otherTitle = normalize(c.book.title)
    if (!c.book.authors.length || c.book.title.length > 80 || STUDY_GUIDE.test(c.book.title) || isUnsuitable(c.book)) return []
    // Other editions, retellings and boxed sets of the book itself.
    if (otherTitle === title || workKey(c.book) === workKey(book) || (title.length > 4 && otherTitle.includes(title))) return []
    const sameAuthor = Boolean(author) && surname(c.book.authors[0]) === author
    if (!sameAuthor && c.readers < MIN_READERS) return []
    const own = genresOf([...c.subjects])
    const common = [...genres].filter((g) => own.has(g))
    // A children's book leads to other children's books or the author's, and never to a genre for older readers it is not one of itself.
    if (genres.has('children') && ((!own.has('children') && !sameAuthor) || NOT_FOR_CHILDREN.some((g) => own.has(g) && !genres.has(g)))) return []
    const overlap = common.length / Math.max(1, new Set([...genres, ...own]).size)
    const shared = telling.filter((s) => c.subjects.has(s))
    const weight = shared.reduce((sum, s) => sum + rarity.get(s)!, 0)
    const score = (weight / (c.subjects.size + 15) ** 0.4) * 3
      + overlap * 3
      + Math.log10(1 + c.readers) * 0.8
      + (sameAuthor ? 3 : 0)
      - (own.has('children') && !genres.has('children') ? 1.5 : 0)
    // With little to compare one common subject has to do; otherwise it takes more than the genre's own name.
    const sameGenre = overlap >= 0.5 && weight >= (telling.length > 3 ? 2 : 0.1) && common.some((g) => GENRE_FICTION.has(g))
    return sameAuthor || sameGenre || score >= GOOD_SCORE ? [{ book: c.book, score }] : []
  }).sort((a, b) => b.score - a.score)

  const works = new Set<string>()
  const perAuthor = new Map<string, number>()
  return scored.map((s) => s.book).filter((b) => {
    const key = workKey(b)
    const name = surname(b.authors[0])
    const count = perAuthor.get(name) ?? 0
    if (works.has(key) || count >= MAX_PER_AUTHOR) return false
    works.add(key)
    perAuthor.set(name, count + 1)
    return true
  })
}

const LANGUAGES = ['ger', 'eng', 'fre', 'ita']

/**
 * Books like this one from Open Library, in the book's language and with a text in it. Open Library has no
 * ready-made recommendations, so they are found by shared subjects. Works in `skip` (see workKey) are left out.
 * Empty when there are too few good matches.
 */
export async function findSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>, signal?: AbortSignal): Promise<Book[]> {
  if (book.language && !LANGUAGES.includes(book.language)) return []
  const language = (book.language as LanguageFilter | undefined) ?? languageForUi(uiLanguage)
  const author = book.authors[0] ?? ''
  let subjects = book.subjects
  if (tellingSubjects(subjects).length < ENOUGH_SUBJECTS) {
    const works = await searchWorks(book.title, surname(author), language, signal)
    const main = works.filter((w) => w.book.authors.some((a) => surname(a) === surname(author))).sort((a, b) => b.readers - a.readers)[0]
    subjects = [...subjects, ...(main?.subjects ?? [])]
  }
  const telling = tellingSubjects(subjects)
  if (!telling.length) return []

  const [closest, known, byAuthor] = await Promise.all([
    searchBySubjects(telling, language, undefined, signal),
    searchBySubjects(telling, language, 'readinglog', signal),
    author ? searchOpenLibrary({ text: author, field: 'author', freeOnly: false, language, limit: 20 }, signal).catch(() => []) : [],
  ])
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  const candidates = [...byAuthor.map((b) => ({ book: b, subjects: b.subjects.map(subjectKey), readers: 0 })), ...closest, ...known]
    .filter((c) => c.book.language === language && isReadable(c.book, language) && !skip.has(workKey(c.book)))
  return withText(rankSimilar(book, subjects, candidates).slice(0, MAX_CHECKED), signal)
}

/** The first books that have a text in their own language, in the given order. */
async function withText(ranked: Book[], signal?: AbortSignal): Promise<Book[]> {
  const found = new Set((await withOwnText(ranked, signal)).map((b) => b.id))
  // German texts are mostly the publishers', at the National Library. That costs a request per book, so only while places are free.
  for (let i = 0; i < ranked.length && ranked.slice(0, i).filter((b) => found.has(b.id)).length < MAX_SIMILAR; i += MAX_SIMILAR) {
    const open = ranked.slice(i, i + MAX_SIMILAR).filter((b) => b.language === 'ger' && !found.has(b.id))
    const has = await Promise.all(open.map((b) => findGermanBlurb(b, signal).catch(() => null)))
    open.forEach((b, j) => has[j] && found.add(b.id))
  }
  const books = ranked.filter((b) => found.has(b.id)).slice(0, MAX_SIMILAR)
  return books.length >= MIN_SIMILAR ? books : []
}

/** Finds of this visit, so opening a book again asks for nothing. */
const loaded = new Map<string, Promise<Book[]>>()
const KEEP_LOADED = 50

/** Like findSimilarBooks, but asked only once per book and visit. */
export function loadSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>): Promise<Book[]> {
  const key = `${book.id}|${book.language ?? uiLanguage}`
  let pending = loaded.get(key)
  if (!pending) {
    pending = findSimilarBooks(book, uiLanguage, skip)
    // A failed search (offline, rate limit) is tried again next time.
    pending.catch(() => loaded.delete(key))
    loaded.set(key, pending)
    if (loaded.size > KEEP_LOADED) loaded.delete(loaded.keys().next().value as string)
  }
  return pending
}
