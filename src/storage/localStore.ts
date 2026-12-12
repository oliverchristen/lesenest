import { emptyLibrary, type LibraryState } from './types'

/** Library of a visitor without an account; kept under the original key so existing libraries survive. */
export const GUEST_KEY = 'my-library/v1'

/** Offline copy of an account's library, shown while the server copy loads. */
export const accountKey = (accountId: string) => `lesenest/account/${accountId}`

export function loadLocal(key: string): LibraryState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return emptyLibrary
    const state = JSON.parse(raw) as LibraryState
    if (!state.version) {
      // Version 1 started with four fixed shelves: drop the ones that stayed empty.
      return { version: 2, books: state.books, shelves: state.shelves.filter((s) => state.books.some((b) => b.shelfId === s.id)) }
    }
    return state
  } catch {
    return emptyLibrary
  }
}

export function saveLocal(key: string, state: LibraryState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    // Storage unavailable (private mode): the library lives for this session only.
  }
}

export function clearLocal(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}
