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
