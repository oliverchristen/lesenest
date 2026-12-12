import type { LibraryChanges, LibraryState } from './types'

function changed<T extends { id: string }>(before: T[], after: T[]) {
  const old = new Map(before.map((item) => [item.id, JSON.stringify(item)]))
  const ids = new Set(after.map((item) => item.id))
  return {
    upsert: after.filter((item) => old.get(item.id) !== JSON.stringify(item)),
    remove: before.filter((item) => !ids.has(item.id)).map((item) => item.id),
  }
}

/** Writes needed to bring a stored library from `before` to `after`. */
export function diffLibrary(before: LibraryState, after: LibraryState): LibraryChanges {
  const books = changed(before.books, after.books)
  const shelves = changed(before.shelves, after.shelves)
  return { upsertBooks: books.upsert, deleteBooks: books.remove, upsertShelves: shelves.upsert, deleteShelves: shelves.remove }
}

export function hasChanges(changes: LibraryChanges): boolean {
  return Object.values(changes).some((list) => list.length > 0)
}

/** Combines two libraries; where both hold the same book or shelf, `preferred` wins. */
export function mergeLibraries(preferred: LibraryState, other: LibraryState): LibraryState {
  const bookIds = new Set(preferred.books.map((b) => b.id))
  const shelfIds = new Set(preferred.shelves.map((s) => s.id))
  return {
    version: 2,
    books: [...preferred.books, ...other.books.filter((b) => !bookIds.has(b.id))],
    shelves: [...preferred.shelves, ...other.shelves.filter((s) => !shelfIds.has(s.id))],
  }
}

function applyTo<T extends { id: string }>(items: T[], upsert: T[], remove: string[]): T[] {
  const removed = new Set(remove)
  const updates = new Map(upsert.map((item) => [item.id, item]))
  const kept = items.filter((item) => !removed.has(item.id)).map((item) => updates.get(item.id) ?? item)
  const ids = new Set(kept.map((item) => item.id))
  return [...kept, ...upsert.filter((item) => !ids.has(item.id) && !removed.has(item.id))]
}

/** Replays the changes on another copy of the library, e.g. local edits on a newer server copy. */
export function applyChanges(state: LibraryState, changes: LibraryChanges): LibraryState {
  return {
    version: 2,
    books: applyTo(state.books, changes.upsertBooks, changes.deleteBooks),
    shelves: applyTo(state.shelves, changes.upsertShelves, changes.deleteShelves),
  }
}
