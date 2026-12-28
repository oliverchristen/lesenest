import { textRequest } from '../../supabase/functions/_shared/bookText'
import type { SimilarPick } from '../../supabase/functions/_shared/similarBooks'
import { findGermanBlurb } from '../api/blurb'
import { searchDnb } from '../api/dnb'
import { loadWorks, searchByAuthor, searchBySubjects, searchTitles, searchWorks, subjectKey, withOwnText, type ComparableWork, type LanguageFilter } from '../api/openLibrary'
import { STUDY_GUIDE, normalize } from '../api/search'
import { loadBackend } from '../backend'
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
/** What the common subjects must weigh together, without names of genres. */
const MIN_WEIGHT = 3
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
  'chapter_books', 'grades?_.*', '.*_year_old', 'reading_level.*', '.*_reading_program.*', 'activit.*', 'duan_pian.*', 'chang_pian.*', '.*short_stories.*', 'drama.*', '.*_plays', '.*motion_picture.*', '.*adaptations.*', 'comics?', '.*comic_(books|strips).*', 'comics_.*', '.*graphic_novels?.*', 'graphic_books', 'manga', 'cartoons.*', '.*caricatures.*', 'bandes_dessin.*',
  'novelas?_.*', 'ficci.n_.*', 'literatura_.*', 'romance_alem.o', 'powie.._.*', 't.umaczenia.*', "child(ren('s)?)?_(and_youth_)?(fiction|stories|literature).*", 'juvenile_audience', "youths'_writings", '(toy_and_movable|picture)_books', 'dictionaries', 'poetry',
  '(german|swiss|austrian|american|english)_(drama|fantasy_fiction|science_fiction).*', '(swiss|austrian|german|portuguese|english|american)_(fiction|authors).*', '(women|male)_authors', 'historical_fiction', 'political_fiction', 'action__?(and_)?adventure.*', 'suspense__thriller', 'science_fiction_fantasy__magic', 'love__romance', 'europe(_fiction)?', 'great_britain_fiction',
  'social_life_and_customs', 'manners_and_customs', 'conditions_sociales', 'social_(aspects|conditions)', 'description_and_travel', 'voyages_and_travels', 'politics(_and_government)?', 'political_science', 'diaries', 'personal_narratives', 'investigation', 'religion', 'philosophy', 'mythology', 'nature', 'technology', 'courage', 'design_and_construction',
  'schools?(_fiction)?', 'high_schools', 'boys', 'girls(_fiction)?', 'sisters', 'brothers(_and_sisters)?', 'adolescence', 'friendship_fiction', 'love_fiction', 'humou?r(ous)?', 'lustig', 'witzig', 'fiction_(humorous|coming_of_age)', 'city_and_town_life', 'dorf', 'widerstand', 'schriftsteller', 'man-woman_relationships(_fiction)?',
  'travel_fiction', 'employees', 'influence.*', 'modern__contemporary_fiction', '(fathers|mothers|parents)_and_.*', 'padres_e_.*', 'safe_deposit_boxes', 'escuelas.*', 'school_stories', 'high_school_students', 'teenagers', 'good_and_evil', 'bien_y_mal', 'heroes', 'stories', 'humorous_stories', 'mystery__suspense', 'biography__.*', 'women_biography', 'non-?fiction', 'cartoonists', 'tecknade_serier', '.*_\\(state\\)_fiction',
  'england(_in)?_fiction', 'interpersonal_relations', 'psychological_aspects', 'future', 'friends', 'self-actualization_\\(psychology\\)', 'magic_fiction', 'magia',
  'fiktionale_darstellung', 'erzählende_literatur.*', 'erlebnisbericht', 'mann', 'women', 'men', 'psychology', 'biography', 'life', 'love', 'death', 'famil.*', 'frau', 'mord', 'murder', 'homicide', 'asesinato', 'travel', 'voyage', 'friendship', 'freundschaft', 'abenteuer', 'conduct_of_life', '[\\d.]+e?_?s?\\.?', '.*\\d{4}',
].join('|')})$`)

/** Bilingual and simplified editions for learners. */
const SCHOOL_EDITION = /zweisprachig|bilingual|\blevel\b|beginner|to learn/i

const isTelling = (key: string) => key.length > 2 && key.length < 45 && !/[()]{2}|--/.test(key) && !VAGUE.test(key)

/** The subjects that tell what a book is about, as Open Library indexes them. */
export function tellingSubjects(subjects: string[]): string[] {
  return [...new Set(subjects.map(subjectKey))].filter(isTelling).slice(0, MAX_SUBJECTS)
}

/** Too broad to compare by, or only a format: a comic for children and one about Kafka have nothing in common. */
const BROAD = new Set(['novel', 'nonfiction', 'comic'])
/** Subjects that only name a genre. They help to order books, but do not make two of them alike. */
const GENRE_NAME = /^((fiction_)?(crime|mystery|detective|fantasy|horror|thrillers?|suspense|science_fiction|romance|adventure)(_(fiction|stories|tales|and|general|suspense|mystery|detective|thrillers?|contemporary|epic|action|adventure))*|fiction_(mystery|science_fiction|action|romance|fantasy|thrillers)_.*|detective_and_mystery_stories.*|love_stories|adventure_(stories|and_adventurers).*|kriminal(fall|roman|romane)|krimi|thrillers?)(_fiction)?$/
/** Young-adult romances are often tagged as juvenile fiction, too. */
const NOT_FOR_CHILDREN = ['horror', 'thriller', 'romance']

function genresOf(subjects: string[]): Set<string> {
  const text = subjects.join(' ').toLowerCase().replaceAll('_', ' ')
  return new Set(CATEGORIES.filter((c) => !BROAD.has(c.key) && c.keywords.some((k) => text.includes(k))).map((c) => c.key))
}

const isComic = (subjects: string[]) => subjects.some((s) => /comic|graphic[ _]novel|manga/i.test(s))

/** The last name, also of authors a catalogue lists as «Spyri, Johanna». */
const surname = (name: string | undefined) => normalize(latinName(name ?? '').replace(/^([^,]+),.*$/, '$1')).split(' ').pop() ?? ''

/** «orphan», «orphans» and «orphans_fiction» are one subject. */
const plainSubject = (key: string) => key.replace(/^fiction_+|(_in)?_fiction$/g, '').replace(/s$/, '')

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
    if (isComic(work.subjects) && !isComic(subjects) && !sameAuthor) return []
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
    // The same genre alone is no likeness: the books must share what they are about. A single common subject
    // is mostly a side issue, so it counts only between books of one genre.
    const shared = telling.filter((s) => keys.has(s))
    const topics = new Map<string, number>()
    for (const s of shared) if (!GENRE_NAME.test(s)) topics.set(plainSubject(s), Math.max(rarity.get(s)!, topics.get(plainSubject(s)) ?? 0))
    const topic = [...topics.values()].reduce((sum, w) => sum + w, 0)
    const alike = topic >= MIN_WEIGHT && (topics.size > 1 || shared.some((s) => GENRE_NAME.test(s)))
    return sameAuthor || (alike && score >= MIN_SCORE) ? [{ work, score }] : []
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
  const searches = await Promise.allSettled(
    telling.length ? [searchBySubjects(telling, language, undefined, signal), searchBySubjects(telling, language, 'readinglog', signal)] : [],
  )
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (searches.length && searches.every((r) => r.status === 'rejected')) throw (searches[0] as PromiseRejectedResult).reason
  const candidates = [...byAuthor, ...searches.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))].filter((c) => c.id !== book.id)
  const ranked = rankSimilar(book, subjects, candidates).slice(0, MAX_LOADED)
  const books = (await loadWorks(ranked.map((w) => w.id), language, signal))
    .filter((b) => b.language === language && isReadable(b, language) && !skip.has(workKey(b)))
  return withText(withoutDoubles(book, books), signal)
}

/** Without the subtitle, or the volume of a series: «Tom Gates: Wo ich bin, ist Chaos», «Dork Diaries. Band 1». */
const mainTitle = (title: string) => title.replace(/\s*([:(]|\. | [-–] ).*$/, '')

/** Catalogues shorten and lengthen titles, so one may start with the other. Only for books by the same author. */
function sameTitle(a: string, b: string): boolean {
  const [short, long] = [normalize(a), normalize(b)].sort((x, y) => x.length - y.length)
  return short.length > 0 && (long === short || (short.length > 3 && long.startsWith(`${short} `)) || normalize(mainTitle(a)) === normalize(mainTitle(b)))
}

/**
 * The catalogue books for titles an AI picked, in its order. An AI can invent a book, so only those a catalogue lists
 * with the same title and author, in the language, get through. Books Open Library lacks may be in the DNB.
 */
export async function findPicks(book: Book, picks: SimilarPick[], language: LanguageFilter, skip: Set<string>, signal?: AbortSignal): Promise<Book[]> {
  const wanted = picks.map((p) => ({ titles: [p.title, p.original], surname: surname(p.author) })).filter((p) => p.surname && p.titles.every((t) => normalize(t)))
  if (!wanted.length) return []
  const sameAuthor = (authors: string[], name: string) => authors.some((a) => surname(a) === name)
  const works = await searchTitles(wanted.map((w) => ({ ...w, titles: [...w.titles, ...w.titles.map(mainTitle)] })), language, signal)
  const loaded = new Map((await loadWorks(works.slice(0, MAX_LOADED).map((w) => w.id), language, signal)).map((b) => [b.id, b]))
  const usable = (b: Book) => b.language === language && isReadable(b, language)
  const found = await Promise.all(wanted.map(async ({ titles, surname: name }) => {
    const candidates = works.filter((w) => sameAuthor(w.authors, name) && loaded.has(w.id) && usable(loaded.get(w.id)!))
    const listedAs = (w: ComparableWork) => [w.title, loaded.get(w.id)!.title]
    // The exact title first: another volume of the series may start the same.
    const work = candidates.find((w) => listedAs(w).some((l) => titles.some((t) => normalize(l) === normalize(t))))
      ?? candidates.filter((w) => listedAs(w).some((l) => titles.some((t) => sameTitle(l, t))))
        .sort((a, b) => loaded.get(a.id)!.title.length - loaded.get(b.id)!.title.length)[0]
    if (work) return loaded.get(work.id)
    if (language !== 'ger') return undefined
    const records = await searchDnb({ text: `${titles[0]} ${name}`, field: 'all', freeOnly: false, language }, signal).catch(() => [])
    // The shortest title is the plain edition, not «Limited Edition 16».
    return records.map((r) => r.book).filter((b) => usable(b) && sameAuthor(b.authors, name) && sameTitle(b.title, titles[0]))
      .sort((a, b) => a.title.length - b.title.length)[0]
  }))
  const books = found.filter((b) => b !== undefined && b.id !== book.id && !skip.has(workKey(b))) as Book[]
  return withText(withoutDoubles(book, books), signal)
}

/** What the row shows. */
export interface Similar {
  books: Book[]
  /** Picked by an AI, which the row says. */
  byAi: boolean
}

/**
 * Books picked by the AI, or where it has none (it does not know the book, nobody is signed in, the daily limit is
 * reached or it fails) those the catalogue's subjects lead to.
 */
export async function pickSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>): Promise<Similar> {
  const request = textRequest({ title: book.title, author: book.authors[0] ?? '', language: book.language ?? languageForUi(uiLanguage) })
  const backend = request && (await loadBackend())
  const picks = backend ? await backend.similarBooks(request).catch(() => null) : null
  if (request && picks?.length) {
    const books = await findPicks(book, picks, request.language as LanguageFilter, skip).catch(() => [])
    if (books.length) return { books, byAi: true }
  }
  return { books: await findSimilarBooks(book, uiLanguage, skip), byAi: false }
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
const STORAGE_KEY = 'lesenest/similar/3'
const KEEP_FOUND = 60
const DAY_MS = 24 * 60 * 60 * 1000

interface Kept extends Similar {
  key: string
  at: number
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

/** The books found earlier: the AI's picks stand for 30 days, others only for one, as there may be picks by then. */
export function knownSimilarBooks(book: Book, uiLanguage: string, now = Date.now()): Similar | undefined {
  const kept = readKept().find((k) => k.key === keyOf(book, uiLanguage))
  return kept && now - kept.at < (kept.byAi ? 30 : 1) * DAY_MS ? kept : undefined
}

const pending = new Map<string, Promise<Similar>>()

/** Like pickSimilarBooks, but keeps what it finds, and searches only once at a time for a book. */
export function loadSimilarBooks(book: Book, uiLanguage: string, skip: Set<string>): Promise<Similar> {
  const key = keyOf(book, uiLanguage)
  let search = pending.get(key)
  if (!search) {
    search = pickSimilarBooks(book, uiLanguage, skip)
      .then((similar) => {
        keep({ key, at: Date.now(), byAi: similar.byAi, books: similar.books.map((b) => ({ ...b, languages: [] })) })
        return similar
      })
      .finally(() => pending.delete(key))
    pending.set(key, search)
  }
  return search
}
