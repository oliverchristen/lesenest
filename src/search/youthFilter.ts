import type { Book } from '../types'
import { isUnsuitable } from '../suggestions/taste'

const KEY = 'lesenest/youth-filter'

/** Whether search results hide books for adults only. On unless the reader switched it off on this device. */
export function youthFilterOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function saveYouthFilter(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, 'off')
  } catch {
    // Storage blocked: the choice holds for this visit only.
  }
}

/** The books to show, and how many the filter held back. */
export function applyYouthFilter(books: Book[], on: boolean): { books: Book[]; hidden: number } {
  if (!on) return { books, hidden: 0 }
  const shown = books.filter((b) => !isUnsuitable(b))
  return { books: shown, hidden: books.length - shown.length }
}
