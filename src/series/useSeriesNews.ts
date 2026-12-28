import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Account, Backend } from '../backend'
import type { SeriesNews } from '../backend/types'
import { latinBook } from '../library/script'
import type { Book } from '../types'
import { workKey } from '../../supabase/functions/_shared/series'

/** Looks again when the app comes back to the front, at most this often. */
const REFRESH_MS = 30 * 60 * 1000

/** New volumes not in the library in any edition: a volume added meanwhile drops out by itself. */
export function notOwned(news: SeriesNews[], books: Book[]): SeriesNews[] {
  const ids = new Set(books.map((b) => b.id))
  const works = new Set(books.map((b) => workKey(b.title, b.authors)))
  return news.filter((n) => !ids.has(n.book.id) && !works.has(workKey(n.book.title, n.book.authors)))
}

/**
 * New volumes of the reader's series, found by the daily check on the server. Empty without an account
 * or with the in-app hint switched off.
 */
export function useSeriesNews(backend: Backend | null, account: Account | null, books: Book[]) {
  // Kept with the account they belong to, so another account never sees them.
  const [loaded, setLoaded] = useState<{ accountId: string; news: SeriesNews[] } | null>(null)
  // Seen in this visit: the dot on the tab goes, the «New» badge stays until the next visit.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  const on = Boolean(backend && account && !account.seriesHintsOffAt)

  useEffect(() => {
    if (!on || !backend || !account) return
    const accountId = account.id
    let cancelled = false
    let loadedAt = 0
    const load = () => {
      if (document.visibilityState === 'hidden' || Date.now() - loadedAt < REFRESH_MS) return
      loadedAt = Date.now()
      backend.seriesNews().then((news) => { if (!cancelled) setLoaded({ accountId, news: news.map((n) => ({ ...n, book: latinBook(n.book) })) }) }).catch(() => { loadedAt = 0 })
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', load)
    }
  }, [on, backend, account])

  const news = useMemo(() => (on && loaded && loaded.accountId === account?.id ? loaded.news : []), [on, loaded, account])
  const items = useMemo(() => notOwned(news, books), [news, books])
  const setNews = (update: (all: SeriesNews[]) => SeriesNews[]) => setLoaded((l) => (l ? { ...l, news: update(l.news) } : l))
  const unseen = items.filter((n) => !n.seen).length

  const isNew = useCallback((item: SeriesNews) => !item.seen || fresh.has(item.id), [fresh])

  /** Clears the dot on the tab. */
  const markSeen = useCallback(() => {
    const ids = items.filter((n) => !n.seen).map((n) => n.id)
    if (!backend || !ids.length) return
    backend.markSeriesNews(ids, 'seen').then(() => {
      setFresh((before) => new Set([...before, ...ids]))
      setNews((all) => all.map((n) => (ids.includes(n.id) ? { ...n, seen: true } : n)))
    }).catch(() => {})
  }, [backend, items])

  const dismiss = useCallback((id: string) => {
    setNews((all) => all.filter((n) => n.id !== id))
    backend?.markSeriesNews([id], 'dismissed').catch(() => {})
  }, [backend])

  return { items, unseen, isNew, markSeen, dismiss }
}

export type SeriesNewsState = ReturnType<typeof useSeriesNews>
