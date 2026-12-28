import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Book, LibraryBook, ReadingStatus, Shelf } from '../types'
import { applyChanges, diffLibrary, hasChanges, mergeLibraries } from '../storage/diff'
import { accountKey, clearLocal, GUEST_KEY, loadLocal, loadStored, saveLocal, syncedKey } from '../storage/localStore'
import type { LibraryState, RemoteLibrary } from '../storage/types'
import { latinBook } from './script'
import { matchCategory, matchShelf, pruneShelves, resortBooks, tidyShelves } from './sorting'

/** A signed-in account's server library. */
export interface Remote {
  accountId: string
  library: RemoteLibrary
}

/** A book from an import, with what the reader recorded about it elsewhere. */
export interface ImportedBook {
  book: Book
  /** The library book it stands for, when it is there already. */
  existingId?: string
  status: ReadingStatus
  rating?: number
  readAt?: string
  addedAt?: string
}

export type SyncStatus = 'local' | 'loading' | 'synced' | 'saving' | 'error'

/**
 * The library and its actions. Without an account it lives in the browser; with one, the server copy
 * is the truth, a guest library is merged into it once, and every change is written back as a diff.
 * Edits the server has not confirmed yet (made while loading, offline or after a failed save) are
 * replayed on the server copy when it loads, so they are neither lost nor undone.
 */
export function useLibrary(remote: Remote | null = null) {
  const storageKey = remote ? accountKey(remote.accountId) : GUEST_KEY
  const [state, setState] = useState<LibraryState>(() => tidyShelves(loadLocal(storageKey)))
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(remote ? 'loading' : 'local')
  const [retry, setRetry] = useState(0)
  // What the server holds as far as we know, including writes on their way; null while nothing is loaded.
  const serverState = useRef<LibraryState | null>(null)
  // What the server has confirmed: local edits since then are still to be sent.
  const confirmed = useRef<{ accountId: string; state: LibraryState } | null>(null)
  // Counts loads, so a write from before a reload cannot confirm anything.
  const generation = useRef(0)
  const failed = useRef(false)
  const writes = useRef<Promise<void>>(Promise.resolve())
  const [loadedKey, setLoadedKey] = useState(storageKey)

  // Switching between guest and account shows that library's local copy at once.
  if (loadedKey !== storageKey) {
    setLoadedKey(storageKey)
    setState(tidyShelves(loadLocal(storageKey)))
    setSyncStatus(remote ? 'loading' : 'local')
  }

  useEffect(() => {
    serverState.current = null
    if (!remote) return
    const { accountId } = remote
    if (confirmed.current?.accountId !== accountId) {
      // Without a record of the last sync, the local copy counts as synced: books removed on another device stay removed.
      const state = loadStored(syncedKey(accountId)) ?? loadLocal(accountKey(accountId))
      confirmed.current = { accountId, state }
    }
    let cancelled = false
    remote.library.load().then(
      (server) => {
        if (cancelled || !confirmed.current) return
        generation.current += 1
        failed.current = false
        const base = confirmed.current.state
        confirmed.current = { accountId, state: server }
        saveLocal(syncedKey(accountId), server)
        serverState.current = server
        // A guest library from before signing in moves into the account once.
        const guest = loadLocal(GUEST_KEY)
        clearLocal(GUEST_KEY)
        setState((local) => tidyShelves(applyChanges(mergeLibraries(server, guest), diffLibrary(base, local))))
        setSyncStatus('synced')
      },
      () => !cancelled && setSyncStatus('error'),
    )
    return () => {
      cancelled = true
    }
  }, [remote, retry])

  useEffect(() => {
    if (loadedKey !== storageKey) return
    saveLocal(storageKey, state)
    const base = serverState.current
    if (!remote || !base) return
    const changes = diffLibrary(base, state)
    if (!hasChanges(changes)) return
    serverState.current = state
    setSyncStatus('saving')
    const { accountId } = remote
    const loadedAt = generation.current
    writes.current = writes.current
      .then(() => remote.library.apply(changes))
      .then(
        () => {
          // After a failed write, later ones do not make the server complete again; the next load sorts it out.
          if (!failed.current && loadedAt === generation.current && confirmed.current?.accountId === accountId) {
            confirmed.current = { accountId, state }
            saveLocal(syncedKey(accountId), state)
          }
          setSyncStatus((s) => (s === 'saving' ? 'synced' : s))
        },
        () => {
          // A write from before a reload no longer matters: the reload replays what it was missing.
          if (loadedAt !== generation.current) return
          failed.current = true
          serverState.current = null
          setSyncStatus('error')
        },
      )
  }, [state, remote, storageKey, loadedKey])

  /** Loads the server copy again and sends what is missing there. */
  const retrySync = useCallback(() => {
    setSyncStatus('loading')
    setRetry((n) => n + 1)
  }, [])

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
    setState((s) => {
      if (s.books.some((b) => b.id === book.id)) return s
      // Books added in quick succession: a shelf made for the one before is used, not made a second time.
      const existing = created && matchShelf(book.subjects, s.shelves)
      const target = existing || shelfId
      return {
        ...s,
        shelves: created && !existing && !s.shelves.some((sh) => sh.id === created.id) ? [...s.shelves, created] : s.shelves,
        books: [...s.books, { ...book, shelfId: target, status: 'none', pinned: false, addedAt: new Date().toISOString() }],
      }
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

  /** Sets the reader's stars; null takes the rating away. */
  const setRating = useCallback((id: string, rating: number | null) => {
    setState((s) => ({
      ...s,
      books: s.books.map((b) => {
        if (b.id !== id) return b
        const { rating: _old, ...rest } = b
        return rating ? { ...rest, rating } : rest
      }),
    }))
  }, [])

  /** Shows the reader's own photo as the cover; null takes it away. */
  const setOwnCover = useCallback((id: string, ownCover: string | null) => {
    setState((s) => ({
      ...s,
      books: s.books.map((b) => {
        if (b.id !== id) return b
        const { ownCover: _old, ...rest } = b
        return ownCover ? { ...rest, ownCover } : rest
      }),
    }))
  }, [])

  /** Fills in page counts found later; a count the book already has stays. */
  const setPages = useCallback((found: Map<string, number>) => {
    setState((s) => ({ ...s, books: s.books.map((b) => (!b.pages && found.has(b.id) ? { ...b, pages: found.get(b.id) } : b)) }))
  }, [])

  /**
   * Adds many books at once (an import), each sorted onto the shelf of its genre. Books already in the
   * library keep their place; they only get a status, rating or reading date they did not have yet.
   */
  const importBooks = useCallback((entries: ImportedBook[]) => {
    setState((s) => {
      let shelves = s.shelves
      const books = [...s.books]
      const index = new Map(books.map((b, i) => [b.id, i]))
      for (const { book, existingId, status, rating, readAt, addedAt } of entries) {
        const at = index.get(existingId ?? book.id)
        if (at !== undefined) {
          const old = books[at]
          books[at] = {
            ...old,
            status: old.status === 'none' ? status : old.status,
            ...(old.rating ?? rating ? { rating: old.rating ?? rating } : {}),
            ...(old.readAt ?? readAt ? { readAt: old.readAt ?? readAt } : {}),
          }
          continue
        }
        let shelfId = matchShelf(book.subjects, shelves)
        if (!shelfId) {
          const category = matchCategory(book.subjects)
          if (category) {
            const created: Shelf = { id: `shelf-${category}-${Date.now().toString(36)}`, category, auto: true }
            shelves = [...shelves, created]
            shelfId = created.id
          }
        }
        const entry: LibraryBook = { ...book, shelfId, status, pinned: false, addedAt: addedAt ?? new Date().toISOString() }
        if (rating) entry.rating = rating
        if (readAt) entry.readAt = readAt
        index.set(book.id, books.length)
        books.push(entry)
      }
      return tidyShelves({ ...s, shelves, books })
    })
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
      // Changed to a genre that already has a shelf: the two become one.
      return tidyShelves({ ...s, shelves: pruneShelves(shelves, books), books })
    })
  }, [])

  const addShelf = useCallback((category: string, customLabel?: string) => {
    setState((s) => {
      const shelves = [...s.shelves, { id: `shelf-${Date.now()}`, category, customLabel }]
      const books = resortBooks(s.books, shelves)
      // A genre that already has a shelf gets no second one.
      return tidyShelves({ ...s, shelves: pruneShelves(shelves, books), books })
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

  // Books saved with Cyrillic names are shown in Latin letters; what is stored stays as it was.
  const books = useMemo(() => state.books.map(latinBook), [state.books])

  // Which library this is (guest or an account), for what is remembered about it.
  return { ...state, books, key: loadedKey, syncStatus, retrySync, has, addBook, removeBook, setStatus, setRating, setOwnCover, setPages, importBooks, moveBook, changeShelfCategory, addShelf, removeShelf }
}

export type Library = ReturnType<typeof useLibrary>
