import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { LibraryBook } from '../types'
import { BADGES, earnedFor, earnedNow, noFeats, type BadgeId, type Feats } from './badges'

/**
 * Badges earned and the feats behind them, kept in this browser. A badge once earned stays, even when the
 * library changes later (a finished book no longer counts as «reading», but the badge was earned).
 */
export interface AchievementState {
  feats: Feats
  earned: BadgeId[]
  /** Earned badges whose note was shown or put away. */
  celebrated: BadgeId[]
  /** The book or series each badge was given for, where one book earns it. */
  reasons: Partial<Record<BadgeId, string>>
  /** False until the badges were first checked against a library: what a reader already had is not celebrated. */
  started: boolean
}

const KEY = 'lesenest/achievements'
const empty: AchievementState = { feats: noFeats, earned: [], celebrated: [], reasons: {}, started: false }
const known = new Set<string>(BADGES.map((b) => b.id))

export function parseState(raw: string | null): AchievementState {
  if (!raw) return empty
  try {
    const parsed = JSON.parse(raw) as Partial<AchievementState>
    const ids = (list: unknown) => (Array.isArray(list) ? list.filter((id): id is BadgeId => known.has(id)) : [])
    const feats = (parsed.feats ?? {}) as Partial<Feats>
    return {
      feats: {
        pets: typeof feats.pets === 'number' ? feats.pets : 0,
        fromSuggestions: Array.isArray(feats.fromSuggestions) ? feats.fromSuggestions.filter((id) => typeof id === 'string') : [],
        triedTwice: Boolean(feats.triedTwice),
        ...(typeof feats.triedTwiceTitle === 'string' ? { triedTwiceTitle: feats.triedTwiceTitle } : {}),
      },
      reasons: Object.fromEntries(Object.entries(parsed.reasons ?? {}).filter(([id, title]) => known.has(id) && typeof title === 'string')),
      earned: ids(parsed.earned),
      celebrated: ids(parsed.celebrated),
      started: Boolean(parsed.started),
    }
  } catch {
    return empty
  }
}

/** The state once the library and feats were checked: new badges are added, and only celebrated after the start. */
export function award(before: AchievementState, books: LibraryBook[]): AchievementState {
  const now = earnedNow(books, before.feats).filter((id) => !before.earned.includes(id))
  const reasons = { ...before.reasons }
  for (const id of now) {
    const title = earnedFor(id, books, before.feats)
    if (title) reasons[id] = title
  }
  const state = now.length ? { ...before, reasons } : before
  // Nothing to check yet: an empty library may just still be loading.
  if (!state.started && books.length === 0) return now.length ? { ...state, earned: [...state.earned, ...now] } : state
  if (!state.started) return { ...state, started: true, earned: [...state.earned, ...now], celebrated: [...state.earned, ...now] }
  return now.length ? { ...state, earned: [...state.earned, ...now] } : state
}

let current: AchievementState | null = null
const listeners = new Set<() => void>()

function read(): AchievementState {
  if (current) return current
  try {
    current = parseState(window.localStorage.getItem(KEY))
  } catch {
    current = empty
  }
  return current
}

function write(next: AchievementState): void {
  if (next === current) return
  current = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Not stored: kept for this visit only.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const updateFeats = (change: (feats: Feats) => Feats) => write({ ...read(), feats: change(read().feats) })

/** The cat on the window sill was petted. */
export const petCat = () => updateFeats((f) => ({ ...f, pets: f.pets + 1 }))

/** Books that came into the library while «For you» suggested them. */
export function recordFromSuggestions(ids: string[]): void {
  const fresh = ids.filter((id) => !read().feats.fromSuggestions.includes(id))
  if (fresh.length) updateFeats((f) => ({ ...f, fromSuggestions: [...f.fromSuggestions, ...fresh] }))
}

/** A book already on the shelf was scanned or looked up again. */
export function recordTriedTwice(title: string): void {
  if (!read().feats.triedTwice) updateFeats((f) => ({ ...f, triedTwice: true, triedTwiceTitle: title }))
}

/** The note about a badge was shown and put away. */
export function celebrate(id: BadgeId): void {
  const state = read()
  if (!state.celebrated.includes(id)) write({ ...state, celebrated: [...state.celebrated, id] })
}

/** Earned badges for this library, and the first one still waiting for its note. */
export function useAchievements(books: LibraryBook[]) {
  const state = useSyncExternalStore(subscribe, read, () => empty)
  useEffect(() => {
    write(award(read(), books))
  }, [books, state.feats])
  return useMemo(() => ({
    state,
    earned: new Set(state.earned),
    pending: state.earned.find((id) => !state.celebrated.includes(id)) ?? null,
  }), [state])
}

/** Counts books that came into the library while «For you» suggested them, however they were added. */
export function useSuggestionPicks(books: LibraryBook[], suggestedIds: string[]): void {
  const suggested = useRef(new Set<string>())
  useEffect(() => {
    for (const id of suggestedIds) suggested.current.add(id)
  }, [suggestedIds])
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    const before = known.current
    known.current = new Set(books.map((b) => b.id))
    if (!before) return
    recordFromSuggestions(books.map((b) => b.id).filter((id) => !before.has(id) && suggested.current.has(id)))
  }, [books])
}

/** For tests: forget the cached state. */
export function resetForTests(): void {
  current = null
}
