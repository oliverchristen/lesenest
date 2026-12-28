import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Account, Backend } from '../backend'
import type { Dismissal } from '../backend/types'
import { toLatin } from '../library/script'
import type { Book } from '../types'
import { workKey } from './taste'

const GUEST_KEY = 'lesenest/dismissed'
const accountKey = (accountId: string) => `lesenest/account/${accountId}/dismissed`

function read(key: string): Dismissal[] {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Dismissal[]) : []
  } catch {
    return []
  }
}

function write(key: string, list: Dismissal[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // Storage blocked: the dismissal holds for this visit (and in the account, when signed in).
  }
}

/** Both lists together, one entry per work; the newer dismissal wins. */
export function mergeDismissals(a: Dismissal[], b: Dismissal[]): Dismissal[] {
  const byKey = new Map<string, Dismissal>()
  for (const d of [...a, ...b]) {
    const previous = byKey.get(d.key)
    if (!previous || previous.dismissedAt < d.dismissedAt) byKey.set(d.key, d)
  }
  return [...byKey.values()].sort((x, y) => x.dismissedAt.localeCompare(y.dismissedAt))
}

export function toDismissal(book: Book, now = new Date()): Dismissal {
  return { key: workKey(book), title: book.title, author: book.authors[0] ?? '', dismissedAt: now.toISOString() }
}

export interface Dismissals {
  list: Dismissal[]
  /** Work keys, for filtering. */
  keys: Set<string>
  dismiss: (book: Book) => void
  undo: (key: string) => void
}

/**
 * Suggestions the reader dismissed. Without an account they stay in this browser; with one they are kept in
 * the account (and a copy on the device), and dismissals made as a guest are carried over on sign-in.
 */
export function useDismissals(backend: Backend | null, account: Account | null): Dismissals {
  const storageKey = account ? accountKey(account.id) : GUEST_KEY
  const [state, setState] = useState<{ storageKey: string; list: Dismissal[] }>(() => ({ storageKey, list: read(storageKey) }))
  // Switching between guest and account shows that list at once.
  const list = state.storageKey === storageKey ? state.list : read(storageKey)

  useEffect(() => {
    if (!backend || !account) return
    let cancelled = false
    const key = accountKey(account.id)
    backend.dismissals()
      .then(async (remote) => {
        // Guest dismissals and ones that did not reach the server yet are sent now.
        const local = mergeDismissals(read(key), read(GUEST_KEY))
        const remoteKeys = new Set(remote.map((d) => d.key))
        await Promise.all(local.filter((d) => !remoteKeys.has(d.key)).map((d) => backend.dismiss(d).catch(() => {})))
        try {
          localStorage.removeItem(GUEST_KEY)
        } catch {
          // Nothing kept.
        }
        if (cancelled) return
        const merged = mergeDismissals(remote, local)
        write(key, merged)
        setState({ storageKey: key, list: merged })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [backend, account])

  const dismiss = useCallback((book: Book) => {
    const dismissal = toDismissal(book)
    const next = mergeDismissals(read(storageKey), [dismissal])
    write(storageKey, next)
    setState({ storageKey, list: next })
    if (backend && account) backend.dismiss(dismissal).catch(() => {})
  }, [backend, account, storageKey])

  const undo = useCallback((key: string) => {
    const next = read(storageKey).filter((d) => d.key !== key)
    write(storageKey, next)
    setState({ storageKey, list: next })
    if (backend && account) backend.undismiss(key).catch(() => {})
  }, [backend, account, storageKey])

  // Dismissals from when names were kept in Cyrillic still hold for the names in Latin letters.
  const keys = useMemo(() => new Set(list.map((d) => toLatin(d.key))), [list])
  return { list, keys, dismiss, undo }
}
