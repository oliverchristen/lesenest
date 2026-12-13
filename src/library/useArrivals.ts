import { useEffect, useState } from 'react'
import type { LibraryBook } from '../types'

/** Ids of the books the library view has shown, so books added elsewhere can arrive visibly. */
const KEY = 'lesenest/seen-books'
/** More at once is a library loading (from another device), not a reader adding books. */
export const MAX_ARRIVALS = 5

export interface Arrivals {
  /** Books that are new since the view last saw the library. */
  ids: Set<string>
  /** The newest of them, for the room to walk to. */
  latest: string | null
}

function loadSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return null
  }
}

function saveSeen(ids: string[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* not stored: nothing flies in next time */ }
}

/** Which of `ids` are new compared with `known`, or none when too many came at once. */
export function newArrivals(books: LibraryBook[], known: Set<string> | null): Arrivals {
  if (!known) return { ids: new Set(), latest: null }
  const fresh = books.filter((b) => !known.has(b.id))
  if (!fresh.length || fresh.length > MAX_ARRIVALS) return { ids: new Set(), latest: null }
  const latest = fresh.reduce((a, b) => (b.addedAt > a.addedAt ? b : a))
  return { ids: new Set(fresh.map((b) => b.id)), latest: latest.id }
}

/**
 * Books that arrived since the library was last on screen, or while it is: added from the search, by
 * scanning or from a suggestion. The first visit ever counts everything as already there.
 */
export function useArrivals(books: LibraryBook[]): Arrivals {
  const [known, setKnown] = useState<Set<string> | null>(() => loadSeen())
  const [arrivals, setArrivals] = useState<Arrivals>(() => newArrivals(books, known))
  const ids = books.map((b) => b.id)
  const changed = known === null || ids.some((id) => !known.has(id)) || ids.length !== known.size

  // Derived while rendering, so the room gets the news in the same update as the books.
  if (changed) {
    const next = new Set(ids)
    if (known) {
      const fresh = newArrivals(books, known)
      if (fresh.latest) setArrivals(fresh)
    }
    setKnown(next)
  }

  const key = ids.join('|')
  useEffect(() => saveSeen(key ? key.split('|') : []), [key])
  return arrivals
}
