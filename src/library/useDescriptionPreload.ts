import { useEffect } from 'react'
import { preloadBookTexts } from '../api/bookText'
import { hasDescription, lacksText, preloadDescriptions } from '../api/openLibrary'
import type { LibraryBook } from '../types'
import type { Library } from './useLibrary'

/** Leaves the start of the app some air, and the catalogue some between two requests. */
const PAUSE_MS = 4000
/** The books most likely to be opened; the store holds more, so search results do not push them out. */
const MAX_BOOKS = 200

const RANK: Record<LibraryBook['status'], number> = { reading: 0, wantToRead: 1, none: 2, read: 3 }

/** What the reader is reading or wants to read first, then the newest books. */
export function likelyFirst(books: LibraryBook[]): LibraryBook[] {
  return [...books].sort((a, b) => RANK[a.status] - RANK[b.status] || b.addedAt.localeCompare(a.addedAt)).slice(0, MAX_BOOKS)
}

/**
 * Fetches the descriptions of the library's books in the background, many with one request, so the books open
 * with their text. They are kept for later visits. `waiting` holds it back, for example during the way in.
 */
export function useDescriptionPreload({ books, syncStatus }: Pick<Library, 'books' | 'syncStatus'>, waiting: boolean): void {
  const ready = !waiting && syncStatus !== 'loading' && syncStatus !== 'error'
  // Other changes to the library, such as a new rating, must not restart it.
  const ids = books.map((b) => b.id).join('|')

  useEffect(() => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    if (!ready || !ids || saveData) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const next = (queue: LibraryBook[]) => {
      if (!queue.length) return
      timer = setTimeout(async () => {
        // After a failed request the rest waits for the next visit.
        const rest = await preloadDescriptions(queue).catch(() => [])
        if (!stopped) next(rest)
      }, PAUSE_MS)
    }
    timer = setTimeout(() => {
      const likely = likelyFirst(books)
      void preloadBookTexts(likely.filter(lacksText)).catch(() => undefined)
      next(likely.filter((b) => !hasDescription(b)))
    }, PAUSE_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, ready])
}
