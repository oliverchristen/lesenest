import { useEffect, useMemo, useState } from 'react'
import { findPageCount } from '../api/pageCount'
import type { Library } from './useLibrary'

const TRIED_KEY = 'lesenest/pages-tried'
/** Books no catalogue had a count for are asked for again after this time. */
const RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000
/** Looked up at once; their counts are saved together, so the library is not written book by book. */
const AT_ONCE = 4
/** Leaves the start of the app and the catalogues some air. */
const PAUSE_MS = 3000

/** Book id -> when it was looked up without a result. */
type Tried = Record<string, number>

function loadTried(): Tried {
  try {
    const all = JSON.parse(localStorage.getItem(TRIED_KEY) ?? '{}') as Tried
    return Object.fromEntries(Object.entries(all).filter(([, at]) => Date.now() - at < RETRY_AFTER_MS))
  } catch {
    return {}
  }
}

function saveTried(tried: Tried): void {
  try { localStorage.setItem(TRIED_KEY, JSON.stringify(tried)) } catch { /* not stored: asked again next time */ }
}

/** Fills in the page counts the library's books were saved without, a few books at a time in the background. */
export function usePageCounts({ books, key, syncStatus, setPages }: Pick<Library, 'books' | 'key' | 'syncStatus' | 'setPages'>): void {
  const [tried, setTried] = useState(loadTried)
  // Books that could not be looked up in this visit (offline, catalogue down).
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const ready = syncStatus !== 'loading' && syncStatus !== 'error'
  const next = useMemo(
    () => (ready ? books.filter((b) => !b.pages && !(b.id in tried) && !failed.has(b.id)).slice(0, AT_ONCE) : []),
    [books, ready, tried, failed],
  )
  // Other changes to the library, such as a new status, must not restart a lookup.
  const batch = next.map((b) => b.id).join('|')

  useEffect(() => {
    if (!batch) return
    const controller = new AbortController()
    const run = async () => {
      const results = await Promise.allSettled(next.map((b) => findPageCount(b, controller.signal)))
      if (controller.signal.aborted) return
      const found = new Map<string, number>()
      const without: Tried = {}
      const broken: string[] = []
      results.forEach((result, i) => {
        if (result.status === 'rejected') broken.push(next[i].id)
        else if (result.value) found.set(next[i].id, result.value)
        else without[next[i].id] = Date.now()
      })
      if (found.size) setPages(found)
      if (Object.keys(without).length) {
        const all = { ...loadTried(), ...without }
        saveTried(all)
        setTried(all)
      }
      if (broken.length) setFailed((old) => new Set([...old, ...broken]))
    }
    const timer = setTimeout(() => void run(), PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // `next` is described by `batch`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, key, setPages])
}
