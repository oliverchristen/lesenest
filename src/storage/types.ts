import type { LibraryBook, Shelf } from '../types'

/** Everything that belongs to one person's library. */
export interface LibraryState {
  version?: number
  books: LibraryBook[]
  shelves: Shelf[]
}

/** The minimal set of writes that turns one library state into another. */
export interface LibraryChanges {
  upsertBooks: LibraryBook[]
  deleteBooks: string[]
  upsertShelves: Shelf[]
  deleteShelves: string[]
}

/** A library kept on a server for a signed-in account. */
export interface RemoteLibrary {
  load(): Promise<LibraryState>
  apply(changes: LibraryChanges): Promise<void>
}

export const emptyLibrary: LibraryState = { version: 2, books: [], shelves: [] }
