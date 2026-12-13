import type { LibraryBook, Shelf } from '../types'
import { CATEGORIES, keywordsFor } from './categories'

/** Returns the id of the best matching shelf, or null for the "unsorted" box. */
export function matchShelf(subjects: string[], shelves: Shelf[]): string | null {
  const lowered = subjects.map((s) => s.toLowerCase())
  let best: { id: string; priority: number } | null = null
  for (const shelf of shelves) {
    const { keywords, priority } = keywordsFor(shelf.category, shelf.customLabel)
    const hit = keywords.some((k) => lowered.some((s) => s.includes(k)))
    if (hit && (!best || priority < best.priority)) best = { id: shelf.id, priority }
  }
  return best?.id ?? null
}

/** Best known category for a book, or null when none fits. */
export function matchCategory(subjects: string[]): string | null {
  const lowered = subjects.map((s) => s.toLowerCase())
  let best: { key: string; priority: number } | null = null
  for (const c of CATEGORIES) {
    if (c.keywords.some((k) => lowered.some((s) => s.includes(k))) && (!best || c.priority < best.priority)) best = { key: c.key, priority: c.priority }
  }
  return best?.key ?? null
}

/** Drops automatically created shelves that hold no books any more. */
export function pruneShelves(shelves: Shelf[], books: LibraryBook[]): Shelf[] {
  return shelves.filter((s) => !s.auto || books.some((b) => b.shelfId === s.id))
}

/** Re-sorts every book that was not placed by hand. */
export function resortBooks(books: LibraryBook[], shelves: Shelf[]): LibraryBook[] {
  const shelfIds = new Set(shelves.map((s) => s.id))
  return books.map((book) => {
    if (book.pinned && book.shelfId && shelfIds.has(book.shelfId)) return book
    const shelfId = matchShelf(book.subjects, shelves)
    return shelfId === book.shelfId ? book : { ...book, shelfId, pinned: false }
  })
}

/** What a shelf stands for: its category, or its own label for a custom shelf. */
function shelfKind(shelf: Shelf): string {
  return shelf.category === 'custom' ? `custom:${(shelf.customLabel ?? '').trim().toLowerCase()}` : shelf.category
}

/**
 * Folds every further shelf of the same kind into the first one, with its books. Two devices, or a guest
 * library merged into an account, can each have made a shelf for the same genre, and a shelf added or
 * changed by hand can repeat one that exists: two shelves with the same sign only split the books.
 * The shelf that stays counts as made by hand when any of the folded shelves was.
 */
export function mergeDuplicateShelves(shelves: Shelf[], books: LibraryBook[]): { shelves: Shelf[]; books: LibraryBook[] } {
  const first = new Map<string, number>()
  const moved = new Map<string, string>()
  const kept: Shelf[] = []
  for (const shelf of shelves) {
    const at = first.get(shelfKind(shelf))
    if (at === undefined) {
      first.set(shelfKind(shelf), kept.length)
      kept.push(shelf)
      continue
    }
    const keeper = kept[at]
    moved.set(shelf.id, keeper.id)
    if (keeper.auto && !shelf.auto) {
      const { auto: _auto, ...manual } = keeper
      kept[at] = manual
    }
  }
  if (moved.size === 0) return { shelves, books }
  return {
    shelves: kept,
    books: books.map((b) => (b.shelfId && moved.has(b.shelfId) ? { ...b, shelfId: moved.get(b.shelfId)! } : b)),
  }
}

/** Cleans up the shelves: one shelf per genre or label, and no automatic shelf left empty. */
export function tidyShelves<T extends { shelves: Shelf[]; books: LibraryBook[] }>(state: T): T {
  const merged = mergeDuplicateShelves(state.shelves, state.books)
  const shelves = pruneShelves(merged.shelves, merged.books)
  if (shelves.length === state.shelves.length && merged.books === state.books) return state
  return { ...state, shelves, books: merged.books }
}
