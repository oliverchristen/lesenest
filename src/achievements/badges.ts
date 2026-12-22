import type { LibraryBook } from '../types'

/**
 * Badges for more than the size of the library: reading, sorting, discovering, and a few silly ones that stay
 * hidden until a reader stumbles on them. Pure, so every rule is unit-tested; what happened outside the library
 * itself (petting the cat, a book taken from «For you») comes in as {@link Feats}.
 */

export type BadgeId =
  | 'seriesHero' | 'bookworm' | 'globetrotter' | 'allRounder' | 'explorer'
  | 'nightOwl' | 'brick' | 'tongueTwister' | 'repeatOffender' | 'timeTraveller' | 'eternalBeginner' | 'catLover'

export interface Badge {
  id: BadgeId
  icon: string
  /** Shown only as «?» until earned. */
  hidden: boolean
  /** What progress counts up to. */
  goal: number
}

/** Volumes of one series, from volume 1 on without a gap, that count as a series completed. */
export const SERIES_GOAL = 3

export const BADGES: Badge[] = [
  { id: 'seriesHero', icon: '📚', hidden: false, goal: SERIES_GOAL },
  { id: 'bookworm', icon: '🐛', hidden: false, goal: 10 },
  { id: 'globetrotter', icon: '🌍', hidden: false, goal: 3 },
  { id: 'allRounder', icon: '🧭', hidden: false, goal: 5 },
  { id: 'explorer', icon: '✨', hidden: false, goal: 5 },
  { id: 'nightOwl', icon: '🦉', hidden: true, goal: 1 },
  { id: 'brick', icon: '🧱', hidden: true, goal: 1 },
  { id: 'tongueTwister', icon: '👅', hidden: true, goal: 1 },
  { id: 'repeatOffender', icon: '🔁', hidden: true, goal: 1 },
  { id: 'timeTraveller', icon: '⏳', hidden: true, goal: 1 },
  { id: 'eternalBeginner', icon: '🔖', hidden: true, goal: 5 },
  { id: 'catLover', icon: '🐈‍⬛', hidden: true, goal: 20 },
]

/** Things a reader did that the library itself does not record. */
export interface Feats {
  /** Times the cat on the window sill was petted. */
  pets: number
  /** Books added while «For you» suggested them. */
  fromSuggestions: string[]
  /** Scanned or looked up a book that was already on the shelf. */
  triedTwice: boolean
  /** Title of the book that was scanned again. */
  triedTwiceTitle?: string
}

export const noFeats: Feats = { pets: 0, fromSuggestions: [], triedTwice: false }

/** Longest run of volumes 1, 2, 3 … of any one series on the shelf, and the series' name. */
function bestSeries(books: LibraryBook[]): { run: number; name?: string } {
  const volumes = new Map<string, { name: string; set: Set<number> }>()
  for (const b of books) {
    if (!b.series?.volume) continue
    const key = b.series.name.trim().toLowerCase()
    if (!volumes.has(key)) volumes.set(key, { name: b.series.name.trim(), set: new Set() })
    volumes.get(key)!.set.add(b.series.volume)
  }
  let best: { run: number; name?: string } = { run: 0 }
  for (const { name, set } of volumes.values()) {
    let n = 0
    while (set.has(n + 1)) n += 1
    if (n > best.run) best = { run: n, name }
  }
  return best
}

export function longestSeriesRun(books: LibraryBook[]): number {
  return bestSeries(books).run
}

/** The longest word of a title, in letters only (so «Wunsch-Punsch» is two words). */
export function longestWord(title: string): number {
  return Math.max(0, ...title.split(/[^\p{L}]+/u).map((w) => w.length))
}

/** Added between midnight and five in the morning, in the reader's own time zone. */
function addedAtNight(book: LibraryBook): boolean {
  const added = new Date(book.addedAt)
  return !Number.isNaN(added.getTime()) && added.getHours() < 5
}

const isBrick = (b: LibraryBook) => (b.pages ?? 0) > 1000
const twistsTongue = (b: LibraryBook) => longestWord(b.title) > 25
const isOld = (b: LibraryBook) => b.year !== undefined && b.year > 0 && b.year < 1900

/**
 * The book (or, for a series, the series) that earns a badge, to say what it was given for.
 * Undefined for badges that count many books or things done in the room.
 */
export function earnedFor(id: BadgeId, books: LibraryBook[], feats: Feats): string | undefined {
  switch (id) {
    case 'seriesHero': {
      const best = bestSeries(books)
      return best.run >= SERIES_GOAL ? best.name : undefined
    }
    case 'nightOwl': return books.find(addedAtNight)?.title
    case 'brick': return books.find(isBrick)?.title
    case 'tongueTwister': return books.find(twistsTongue)?.title
    case 'timeTraveller': return books.find(isOld)?.title
    case 'repeatOffender': return feats.triedTwiceTitle
    default: return undefined
  }
}

/** How far the reader is towards a badge, from 0 up to its goal. */
export function progress(id: BadgeId, books: LibraryBook[], feats: Feats): number {
  const goal = BADGES.find((b) => b.id === id)!.goal
  const count = (() => {
    switch (id) {
      case 'seriesHero': return longestSeriesRun(books)
      case 'bookworm': return books.filter((b) => b.status === 'read').length
      case 'globetrotter': return new Set(books.map((b) => b.language).filter(Boolean)).size
      case 'allRounder': return new Set(books.map((b) => b.shelfId).filter(Boolean)).size
      case 'explorer': return books.filter((b) => feats.fromSuggestions.includes(b.id)).length
      case 'nightOwl': return books.some(addedAtNight) ? 1 : 0
      case 'brick': return books.some(isBrick) ? 1 : 0
      case 'tongueTwister': return books.some(twistsTongue) ? 1 : 0
      case 'repeatOffender': return feats.triedTwice ? 1 : 0
      case 'timeTraveller': return books.some(isOld) ? 1 : 0
      case 'eternalBeginner': return books.filter((b) => b.status === 'reading').length
      case 'catLover': return feats.pets
    }
  })()
  return Math.min(count, goal)
}

/** Badges the library and the reader's feats earn right now. */
export function earnedNow(books: LibraryBook[], feats: Feats): BadgeId[] {
  return BADGES.filter((b) => progress(b.id, books, feats) >= b.goal).map((b) => b.id)
}
