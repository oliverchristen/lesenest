import { findGermanBlurb } from '../api/blurb'
import { loadWorks, searchByAuthor, searchBySubjects, searchWorks, subjectKey, withOwnText, type ComparableWork, type LanguageFilter } from '../api/openLibrary'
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
/** Books found per book: some more than shown, for when the reader adds or dismisses one. */
const MAX_FOUND = 8
/** Best matches whose German edition is looked up, and how many texts are looked up at once. */
const MAX_LOADED = 40
const CHECK_AT_ONCE = 10
/** A text that takes longer to look up counts as missing: one slow answer must not hold up the row. */
const CHECK_MS = 6000
/** Below this score books have too little in common. */
const MIN_SCORE = 5
/** What the common subjects must weigh together: one rare one, or several common ones. */
const MIN_WEIGHT = 2
/** Books few readers know are mostly odd records: reprints, school editions, single parts. */
const MIN_READERS = 10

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
  'fiktionale_darstellung', 'erzählende_literatur.*', 'erlebnisbericht', 'mann', 'women', 'men', 'psychology', 'biography', 'life', 'love', 'death', 'famil.*', 'frau', 'mord', 'murder', 'homicide', 'asesinato', 'travel', 'voyage', 'friendship', 'freundschaft', 'abenteuer', 'conduct_of_life', '[\\d.]+e?_?s?\\.?', '.*\\d{4}',
].join('|')})$`)

/** Bilingual and simplified editions for learners. */
const SCHOOL_EDITION = /zweisprachig|bilingual|\blevel\b|beginner|to learn/i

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

/** The catalogue's usual subjects for books of a genre, to fill the row with well-known books of the same kind. */
const GENRE_SUBJECTS: Record<string, string[]> = {
  crime: ['detective_and_mystery_stories', 'mystery_fiction', 'crime_fiction', 'fiction_mystery__detective_general', 'kriminalfall'],
  thriller: ['thrillers', 'thriller', 'fiction_thrillers_suspense', 'suspense_fiction', 'fiction_suspense'],
  horror: ['horror_fiction', 'horror_tales', 'fiction_horror'],
  fantasy: ['fantasy_fiction', 'fantasy', 'fiction_fantasy_general'],
  scienceFiction: ['science_fiction', 'fiction_science_fiction_general'],
  comic: ['graphic_novels', 'comic_books_strips_etc.'],
}

const isFiction = (subjects: string[]) => subjects.some((s) => /(^|[ _])(fiction|novels?|romans?|fiktionale|erzählende|belletristi)/i.test(s) && !/non-?fiction/i.test(s))

/**
 * Orders candidates by how much they are like the book, best first, and leaves out those too unlike it.
 * A shared subject counts the more the fewer candidates have it, and less in a book tagged with everything.
 */
export function rankSimilar(book: Pick<Book, 'authors'>, subjects: string[], candidates: ComparableWork[]): ComparableWork[] {
  const telling = tellingSubjects(subjects)
  const pool = [...new Map(candidates.map((c) => [c.id, c])).values()].map((work) => ({ work, keys: new Set(work.subjects) }))
  const rarity = new Map(telling.map((s) => {
    const having = pool.filter((c) => c.keys.has(s)).length
    return [s, having ? Math.min(Math.log(1 + pool.length / having), 4) : 0]
  }))
  const genres = genresOf(subjects)
  const fiction = isFiction(subjects)
  // A few subjects without «fiction» among them do not make a book non-fiction.
  const kindKnown = fiction || subjects.length > 8
  const author = surname(book.authors[0])

  // Volumes of one series are tagged unevenly, so an author of mostly romances counts as one with every book.
  const byAuthor = new Map<string, { all: number; romances: number }>()
  for (const { work } of pool) {
    const entry = byAuthor.get(surname(work.authors[0])) ?? { all: 0, romances: 0 }
    entry.all += 1
    if (genresOf(work.subjects).has('romance')) entry.romances += 1
    byAuthor.set(surname(work.authors[0]), entry)
  }

  return pool.flatMap(({ work, keys }) => {
    const readable = work.subjects.map((s) => s.replaceAll('_', ' '))
    if (!work.authors.length || isUnsuitable({ title: work.title, subjects: readable })) return []
    const sameAuthor = Boolean(author) && surname(work.authors[0]) === author
    if (!sameAuthor && work.readers < MIN_READERS) return []
    const own = genresOf(work.subjects)
    const others = byAuthor.get(surname(work.authors[0]))!
    if (genres.has('children') && !genres.has('romance') && !sameAuthor && others.romances * 5 >= others.all * 2) return []
    const common = [...genres].filter((g) => own.has(g))
    // A children's book leads to other children's books or the author's, and never to a genre for older readers it is not one of itself.
    if (genres.has('children') && !own.has('children') && !sameAuthor) return []
    // The same for books on the border: «Krabat» is not tagged as one for children, young-adult romances are.
    if ((genres.has('children') || own.has('children')) && NOT_FOR_CHILDREN.some((g) => own.has(g) && !genres.has(g))) return []
    const overlap = common.length / Math.max(1, new Set([...genres, ...own]).size)
    const weight = telling.reduce((sum, s) => sum + (keys.has(s) ? rarity.get(s)! : 0), 0)
    const score = (weight / (keys.size + 15) ** 0.4) * 3
      + overlap * 3
      + Math.log10(1 + work.readers) * 0.8
      + (sameAuthor ? 3 : 0)
      - (own.has('children') && !genres.has('children') ? 1.5 : 0)
      - (kindKnown && fiction !== isFiction(work.subjects) ? 2 : 0)
      - NOT_FOR_CHILDREN.filter((g) => own.has(g) && !genres.has(g)).length
    const sameGenre = overlap >= 0.5 && common.some((g) => GENRE_FICTION.has(g))
    return sameAuthor || sameGenre || (weight >= MIN_WEIGHT && score >= MIN_SCORE) ? [{ work, score }] : []
  }).sort((a, b) => b.score - a.score).map((s) => s.work)
}

/** Leaves out other editions of the book itself, guides and doubles. */
export function withoutDoubles(book: Pick<Book, 'title' | 'authors'>, ranked: Book[]): Book[] {
  const title = normalize(book.title)
  const works = new Set([workKey(book)])
  return ranked.filter((b) => {
    const other = normalize(b.title)
    if (b.title.length > 80 || STUDY_GUIDE.test(b.title) || SCHOOL_EDITION.test(b.title) || isUnsuitable(b)) return false
    // Retellings and boxed sets carry the title in theirs.
    if (other === title || (title.length > 4 && other.includes(title))) return false
    const key = workKey(b)
    if (works.has(key)) return false
    works.add(key)
    return true
  })
}

/** For books with hardly any subjects: what most of the author's books are about. */
function usualSubjects(works: ComparableWork[]): string[] {
  const counts = new Map<string, number>()
  for (const work of works) for (const s of tellingSubjects(work.subjects)) counts.set(s, (counts.get(s) ?? 0) + 1)
  return [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s]) => s)
}

const LANGUAGES = ['ger', 'eng', 'fre', 'ita']

/**
 * Books like this one from Open Library, in the book's language and with a text in it. Open Library has no
 * ready-made recommendations, so they are found by shared subjects. Works in `skip` (see workKey) are left out.
 * Empty when there are too few good matches; fails when the catalogue does not answer.
 */
export async function findSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>, signal?: AbortSignal): Promise<Book[]> {
  if (book.language && !LANGUAGES.includes(book.language)) return []
  const language = (book.language as LanguageFilter | undefined) ?? languageForUi(uiLanguage)
  const author = latinName((book.authors[0] ?? '').replace(/^([^,]+), *(.+)$/, '$2 $1'))
  const [works, byAuthor] = await Promise.all([
    tellingSubjects(book.subjects).length < ENOUGH_SUBJECTS ? searchWorks(book.title, surname(author), signal).catch(() => []) : [],
    author ? searchByAuthor(author, language, signal).catch(() => []) : [],
  ])
  const main = works.filter((w) => w.authors.some((a) => surname(a) === surname(author))).sort((a, b) => b.readers - a.readers)[0]
  const subjects = [...book.subjects, ...(main?.subjects ?? [])]
  if (tellingSubjects(subjects).length < ENOUGH_SUBJECTS) subjects.push(...usualSubjects(byAuthor))

  const telling = tellingSubjects(subjects)
  const ofGenre = [...genresOf(subjects)].flatMap((g) => GENRE_SUBJECTS[g] ?? [])
  const searches = await Promise.allSettled([
    ...(telling.length ? [searchBySubjects(telling, language, undefined, signal), searchBySubjects(telling, language, 'readinglog', signal)] : []),
    ...(ofGenre.length ? [searchBySubjects(ofGenre, language, 'readinglog', signal)] : []),
  ])
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (searches.length && searches.every((r) => r.status === 'rejected')) throw (searches[0] as PromiseRejectedResult).reason
  const candidates = [...byAuthor, ...searches.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))].filter((c) => c.id !== book.id)
  const ranked = rankSimilar(book, subjects, candidates).slice(0, MAX_LOADED)
  const books = (await loadWorks(ranked.map((w) => w.id), language, signal))
    .filter((b) => b.language === language && isReadable(b, language) && !skip.has(workKey(b)))
  return withText(withoutDoubles(book, books), signal)
}

/** The first books that have a text in their own language, in the given order and at most two per author. */
async function withText(ranked: Book[], signal?: AbortSignal): Promise<Book[]> {
  const known = withOwnText(ranked, signal ?? AbortSignal.timeout(CHECK_MS)).catch(() => []).then((books) => new Set(books.map((b) => b.id)))
  const found: Book[] = []
  const hasRoom = (b: Book) => found.filter((f) => surname(f.authors[0]) === surname(b.authors[0])).length < MAX_PER_AUTHOR
  let open = ranked
  while (open.length && found.length < MAX_FOUND) {
    const batch = open.slice(0, CHECK_AT_ONCE)
    // German texts are mostly the publishers', at the National Library. That costs a request per book.
    const has = await Promise.all(batch.map(async (b) => (await known).has(b.id) || (b.language === 'ger' && (await findGermanBlurb(b, signal ?? AbortSignal.timeout(CHECK_MS)).catch(() => null)) !== null)))
    batch.forEach((b, i) => has[i] && hasRoom(b) && found.push(b))
    open = open.slice(CHECK_AT_ONCE).filter(hasRoom)
  }
  return found.length >= MIN_SIMILAR ? found.slice(0, MAX_FOUND) : []
}

/** Finds kept on the device, so a book opened again shows its row at once. The number drops finds of older rules. */
const STORAGE_KEY = 'lesenest/similar/1'
const KEEP_FOUND = 60
const DAY_MS = 24 * 60 * 60 * 1000

interface Kept {
  key: string
  at: number
  books: Book[]
}

function readKept(): Kept[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Kept[]
  } catch {
    return []
  }
}

function keep(entry: Kept) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...readKept().filter((k) => k.key !== entry.key)].slice(0, KEEP_FOUND)))
  } catch {
    // Storage full or blocked: the books are searched again next time.
  }
}

const keyOf = (book: Book, uiLanguage: string) => `${book.id}|${book.language ?? uiLanguage}`

/** The books found earlier: finds stand for 30 days, an empty search only for one. */
export function knownSimilarBooks(book: Book, uiLanguage: string, now = Date.now()): Book[] | undefined {
  const kept = readKept().find((k) => k.key === keyOf(book, uiLanguage))
  return kept && now - kept.at < (kept.books.length ? 30 : 1) * DAY_MS ? kept.books : undefined
}

const pending = new Map<string, Promise<Book[]>>()

/** Like findSimilarBooks, but keeps what it finds, and searches only once at a time for a book. */
export function loadSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>): Promise<Book[]> {
  const key = keyOf(book, uiLanguage)
  let search = pending.get(key)
  if (!search) {
    search = findSimilarBooks(book, uiLanguage, skip)
      .then((books) => {
        keep({ key, at: Date.now(), books: books.map((b) => ({ ...b, languages: [] })) })
        return books
      })
      .finally(() => pending.delete(key))
    pending.set(key, search)
  }
  return search
}
