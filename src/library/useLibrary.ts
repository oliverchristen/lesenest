import { useCallback, useEffect, useState } from 'react'
import type { Book, LibraryBook, ReadingStatus, Shelf } from '../types'
import { matchCategory, matchShelf, pruneShelves, resortBooks } from './sorting'

// Stored per browser for now. Accounts and cloud storage follow in a later step.
const STORAGE_KEY = 'my-library/v1'

interface LibraryState {
  version?: number
  books: LibraryBook[]
  shelves: Shelf[]
}

// Shelves appear as soon as the first book of a genre arrives.
const initialState: LibraryState = { version: 2, books: [], shelves: [] }

function load(): LibraryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const state = JSON.parse(raw) as LibraryState
    if (!state.version) {
      // Version 1 started with four fixed shelves: drop the ones that stayed empty.
      return { version: 2, books: state.books, shelves: state.shelves.filter((s) => state.books.some((b) => b.shelfId === s.id)) }
    }
    return state
  } catch {
    return initialState
  }
}

export function useLibrary() {
  const [state, setState] = useState<LibraryState>(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage unavailable (private mode): the library lives for this session only.
    }
  }, [state])

  const has = useCallback((id: string) => state.books.some((b) => b.id === id), [state.books])

  /** Adds a book and returns the shelf it went to (a new one if its genre had none), or null for the crate. */
  const addBook = useCallback((book: Book): Shelf | null => {
    let shelves = state.shelves
    let shelfId = matchShelf(book.subjects, shelves)
    let created: Shelf | null = null
    if (!shelfId) {
      const category = matchCategory(book.subjects)
      if (category) {
        created = { id: `shelf-${category}-${Date.now().toString(36)}`, category, auto: true }
        shelves = [...shelves, created]
        shelfId = created.id
      }
    }
    setState((s) => s.books.some((b) => b.id === book.id) ? s : {
      ...s,
      shelves: created && !s.shelves.some((sh) => sh.id === created.id) ? [...s.shelves, created] : s.shelves,
      books: [...s.books, { ...book, shelfId, status: 'none', pinned: false, addedAt: new Date().toISOString() }],
    })
    return shelves.find((sh) => sh.id === shelfId) ?? null
  }, [state.shelves])

  const removeBook = useCallback((id: string) => {
    setState((s) => {
      const books = s.books.filter((b) => b.id !== id)
      return { ...s, books, shelves: pruneShelves(s.shelves, books) }
    })
  }, [])

  const setStatus = useCallback((id: string, status: ReadingStatus) => {
    setState((s) => ({ ...s, books: s.books.map((b) => (b.id === id ? { ...b, status } : b)) }))
  }, [])

  const moveBook = useCallback((id: string, shelfId: string | null) => {
    setState((s) => {
      const books = s.books.map((b) => (b.id === id ? { ...b, shelfId, pinned: shelfId !== null } : b))
      return { ...s, books, shelves: pruneShelves(s.shelves, books) }
    })
  }, [])

  const changeShelfCategory = useCallback((shelfId: string, category: string, customLabel?: string) => {
    setState((s) => {
      // A shelf the user configured is no longer automatic.
      const shelves = s.shelves.map((sh) => (sh.id === shelfId ? { ...sh, category, customLabel, auto: false } : sh))
      const books = resortBooks(s.books, shelves)
      return { ...s, shelves: pruneShelves(shelves, books), books }
    })
  }, [])

  const addShelf = useCallback((category: string, customLabel?: string) => {
    setState((s) => {
      const shelves = [...s.shelves, { id: `shelf-${Date.now()}`, category, customLabel }]
      const books = resortBooks(s.books, shelves)
      return { ...s, shelves: pruneShelves(shelves, books), books }
    })
  }, [])

  const removeShelf = useCallback((shelfId: string) => {
    setState((s) => {
      const shelves = s.shelves.filter((sh) => sh.id !== shelfId)
      const books = s.books.map((b) => (b.shelfId === shelfId ? { ...b, shelfId: null, pinned: false } : b))
      const sorted = resortBooks(books, shelves)
      return { ...s, shelves: pruneShelves(shelves, sorted), books: sorted }
    })
  }, [])

  return { ...state, has, addBook, removeBook, setStatus, moveBook, changeShelfCategory, addShelf, removeShelf }
}

export type Library = ReturnType<typeof useLibrary>
