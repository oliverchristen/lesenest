import { useSyncExternalStore } from 'react'
import { routeFromHash } from '../navigation/routes'

/**
 * Whether the way into the library is still playing at the start. The welcome tour and the guide wait
 * for it, so nothing covers the flight and nothing is missed behind it.
 *
 * It is pending from the start when the app opens on the library, until the room says the visitor is
 * inside, or the library shows flat shelves, or the room cannot start. A safety timeout ends it in any case.
 */
let pending = typeof window !== 'undefined' && routeFromHash(window.location.hash).route === 'library'
const listeners = new Set<() => void>()
/** Time for the room to load and start the way in; once it plays, it ends by itself. */
const SAFETY = 20_000

const safety = pending ? setTimeout(() => finishEntry(), SAFETY) : undefined

/** The way in is playing now and will end by itself. */
export function entryStarted(): void {
  clearTimeout(safety)
}

export function entryPending(): boolean {
  return pending
}

export function finishEntry(): void {
  if (!pending) return
  pending = false
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useEntryPending(): boolean {
  return useSyncExternalStore(subscribe, entryPending, () => false)
}

/** Remembered per browser session: later starts in the same session only open the door. */
const SESSION_KEY = 'lesenest/entered'

export function enteredThisSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) !== null
  } catch {
    return false
  }
}

export function markEnteredThisSession(): void {
  try {
    sessionStorage.setItem(SESSION_KEY, '1')
  } catch {
    // Without storage every start flies in.
  }
}
