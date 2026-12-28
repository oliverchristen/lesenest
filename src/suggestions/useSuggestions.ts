import { useEffect, useMemo, useState } from 'react'
import type { AiSuggestion } from '../backend/types'
import { hasCyrillic, latinBook } from '../library/script'
import type { Book, LibraryBook } from '../types'
import { findSuggestedBook, hasOwnText, suggestFromOpenLibrary, type Suggestions } from './openLibrary'
import { PERSONAL_FROM, isUnsuitable, libraryFingerprint, tasteProfile, workKey } from './taste'

export interface Suggestion {
  book: Book
  /** Why it fits, from the AI; missing for catalogue suggestions. */
  reason?: string
}

export interface SuggestionsState {
  status: 'loading' | 'ready' | 'error'
  kind: Suggestions['kind'] | 'ai'
  items: Suggestion[]
  /** State of the AI round, when the reader switched it on. */
  ai: 'off' | 'loading' | 'ready' | 'limit' | 'error'
}

export interface AiSource {
  accountId: string
  suggest: (books: { title: string; author: string }[], language: string, exclude?: { title: string; author: string }[]) => Promise<AiSuggestion[]>
}

/** A new number drops rounds worked out by older rules. */
const CATALOGUE_KEY = 'lesenest/suggestions/2'
const aiKey = (accountId: string) => `lesenest/suggestions-ai/${accountId}`
/** Titles and authors sent to the AI: the newest books say most about current taste. */
const AI_BOOKS = 150

/** The local date, so a new day starts at the reader's midnight. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the suggestions are simply worked out again next time.
  }
}

interface CatalogueCache {
  day: string
  fingerprint: string
  uiLanguage: string
  result: Suggestions
}

interface AiCache {
  day: string
  uiLanguage: string
  items: { book: Book; reason: string }[]
  /** The last round failed: no new round today after 'limit', none for an hour after 'error'. */
  failed?: 'limit' | 'error'
  failedAt?: number
}

const RETRY_AFTER_ERROR_MS = 60 * 60 * 1000

/** Whether the kept AI round still stands, so no new (paid) round is asked for. */
export function aiCacheFresh(cached: AiCache | null, day: string, uiLanguage: string, now = Date.now()): boolean {
  if (!cached || cached.day !== day || cached.uiLanguage !== uiLanguage) return false
  return cached.failed !== 'error' || now - (cached.failedAt ?? 0) < RETRY_AFTER_ERROR_MS
}

/** Forgets the AI suggestions kept on this device, for when the reader switches them off. */
export function clearAiSuggestions(accountId: string) {
  try {
    localStorage.removeItem(aiKey(accountId))
  } catch {
    // Nothing kept.
  }
}

/**
 * The «For you» row: catalogue suggestions for everyone, worked out again when books come or go or a day passed;
 * AI suggestions with reasons on top for readers who switched them on, asked for at most once a day.
 */
/** Books the reader dismissed: never shown, and named to the AI so it does not suggest them. */
export interface Excluded {
  keys: Set<string>
  list: { title: string; author: string }[]
}

const NO_EXCLUSIONS: Excluded = { keys: new Set(), list: [] }
/** Dismissed books named to the AI, newest first; enough to steer it without a long prompt. */
const AI_EXCLUDE = 100
/** With fewer suggestions left after dismissals, the catalogue is asked for more. */
export const REFILL_BELOW = 4

export function useSuggestions(books: LibraryBook[], uiLanguage: string, ai: AiSource | null, excluded: Excluded = NO_EXCLUSIONS): SuggestionsState {
  const fingerprint = libraryFingerprint(books)
  const day = today()
  const catalogueKey = `${fingerprint}|${uiLanguage}|${day}`
  // The books at the time the fingerprint last changed; status changes alone do not start a new round.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const snapshot = useMemo(() => books, [fingerprint])

  // Results of finished rounds, each with the key it was worked out for.
  const [catalogueDone, setCatalogueDone] = useState<{ key: string; result: Suggestions | null; failed?: boolean } | null>(null)
  const cachedCatalogue = useMemo(() => {
    const cached = read<CatalogueCache>(CATALOGUE_KEY)
    return { cached, fresh: Boolean(cached && `${cached.fingerprint}|${cached.uiLanguage}|${cached.day}` === catalogueKey) }
  }, [catalogueKey])

  useEffect(() => {
    if (cachedCatalogue.fresh) return
    const controller = new AbortController()
    suggestFromOpenLibrary(snapshot, uiLanguage, controller.signal, excluded.keys)
      .then((result) => {
        write(CATALOGUE_KEY, { day, fingerprint, uiLanguage, result } satisfies CatalogueCache)
        setCatalogueDone({ key: catalogueKey, result })
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== 'AbortError') setCatalogueDone({ key: catalogueKey, result: null, failed: true })
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogueKey])

  const accountId = ai?.accountId
  const suggest = ai?.suggest
  const enoughBooks = snapshot.length >= PERSONAL_FROM
  const aiKeyNow = accountId && suggest && enoughBooks ? `${accountId}|${uiLanguage}|${day}` : null
  const [aiDone, setAiDone] = useState<{ key: string; items: { book: Book; reason: string }[]; status: 'ready' | 'limit' | 'error' } | null>(null)
  const cachedAi = useMemo(() => {
    if (!aiKeyNow || !accountId) return { cached: null, fresh: false }
    const cached = read<AiCache>(aiKey(accountId))
    return { cached, fresh: aiCacheFresh(cached, day, uiLanguage) }
  }, [aiKeyNow, accountId, day, uiLanguage])

  useEffect(() => {
    // Once per key: a failed round is not repeated when the page re-renders or the library reloads.
    if (!aiKeyNow || !accountId || !suggest || cachedAi.fresh || aiDone?.key === aiKeyNow) return
    const controller = new AbortController()
    const newest = [...snapshot].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, AI_BOOKS)
    const language = tasteProfile(snapshot, uiLanguage).language
    // The server refuses texts over 200 characters; long subtitles say nothing about taste anyway.
    const exclude = excluded.list.slice(-AI_EXCLUDE).map((d) => ({ title: d.title.slice(0, 200), author: d.author.slice(0, 200) }))
    suggest(newest.map((b) => ({ title: b.title.slice(0, 200), author: (b.authors[0] ?? '').slice(0, 200) })), uiLanguage, exclude)
      .then(async (suggestions) => {
        // Each suggestion is looked up in the catalogue for its cover; ones not found or without a text in their language are left out.
        const found = await Promise.all(suggestions.map(async (s) => {
          const book = await findSuggestedBook(s.title, s.author, language, controller.signal).catch(() => null)
          if (!book || isUnsuitable(book)) return null
          return (await hasOwnText(book, controller.signal).catch(() => false)) ? { book, reason: s.reason } : null
        }))
        const seen = new Set(snapshot.map(workKey))
        const items = found.filter((f): f is { book: Book; reason: string } => {
          if (!f || seen.has(workKey(f.book))) return false
          seen.add(workKey(f.book))
          return true
        })
        if (controller.signal.aborted) return
        write(aiKey(accountId), { day, uiLanguage, items } satisfies AiCache)
        setAiDone({ key: aiKeyNow, items, status: 'ready' })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const failed = (error as { reason?: string }).reason === 'limit' ? 'limit' : 'error'
        write(aiKey(accountId), { day, uiLanguage, items: cachedAi.cached?.items ?? [], failed, failedAt: Date.now() } satisfies AiCache)
        setAiDone({ key: aiKeyNow, items: [], status: failed })
      })
    return () => controller.abort()
    // A new round only on a new day or language, not for every added book: each round costs money.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiKeyNow])

  // What to show now: a finished round for the current key, the cache, or the last result while loading.
  const catalogueResult = catalogueDone?.key === catalogueKey ? catalogueDone.result : cachedCatalogue.cached?.result ?? catalogueDone?.result ?? null
  const catalogueStatus = cachedCatalogue.fresh ? 'ready' : catalogueDone?.key === catalogueKey ? (catalogueDone.failed ? 'error' : 'ready') : 'loading'
  let aiStatus: SuggestionsState['ai'] = 'off'
  let aiItems: { book: Book; reason: string }[] = []
  if (aiKeyNow) {
    if (aiDone?.key === aiKeyNow) {
      aiStatus = aiDone.status
      aiItems = aiDone.items.length ? aiDone.items : cachedAi.cached?.items ?? []
    } else if (cachedAi.fresh) {
      aiStatus = cachedAi.cached?.failed ?? 'ready'
      aiItems = cachedAi.cached?.items ?? []
    } else {
      aiStatus = 'loading'
      aiItems = cachedAi.cached?.items ?? []
    }
  }

  // Dismissed books leave the row at once, whichever round found them. Rounds kept from an older version can hold Cyrillic.
  const shown = <T extends { book: Book }>(items: T[]) => items
    .filter((i) => !hasCyrillic(i.book.title))
    .map((i) => ({ ...i, book: latinBook(i.book) }))
    .filter((i) => !excluded.keys.has(workKey(i.book)))
  const aiShown = shown(aiItems)
  const useAi = aiShown.length >= 4
  const catalogueShown = shown((catalogueResult?.books ?? []).map((book) => ({ book })))

  // Dismissals used up the round: look for more, once per dismissal. The finds go to the end, so the books
  // still shown keep their places and «Undo» finds the dismissed one where it was.
  const [refillTried, setRefillTried] = useState<string | null>(null)
  const usedUp = !useAi && catalogueStatus === 'ready' && catalogueResult !== null
    && catalogueShown.length < REFILL_BELOW && catalogueShown.length < catalogueResult.books.length
  const refillKey = usedUp ? `${catalogueKey}|${excluded.list.length}` : null
  useEffect(() => {
    if (!refillKey || !catalogueResult) return
    const controller = new AbortController()
    const skip = new Set([...excluded.keys, ...catalogueResult.books.map(workKey)])
    suggestFromOpenLibrary(snapshot, uiLanguage, controller.signal, skip)
      .then((more) => {
        if (controller.signal.aborted) return
        const result = { kind: catalogueResult.kind, books: [...catalogueResult.books, ...more.books] }
        write(CATALOGUE_KEY, { day, fingerprint, uiLanguage, result } satisfies CatalogueCache)
        setCatalogueDone({ key: catalogueKey, result })
        setRefillTried(refillKey)
      })
      .catch(() => {
        if (!controller.signal.aborted) setRefillTried(refillKey)
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refillKey])
  const refilling = refillKey !== null && refillTried !== refillKey && !catalogueShown.length

  return {
    status: useAi ? 'ready' : refilling ? 'loading' : catalogueStatus === 'error' && catalogueResult ? 'ready' : catalogueStatus,
    kind: useAi ? 'ai' : catalogueResult?.kind ?? (enoughBooks ? 'personal' : 'classics'),
    items: useAi ? aiShown : catalogueShown,
    ai: aiStatus,
  }
}
