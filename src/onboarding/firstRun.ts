import { GUEST_KEY } from '../storage/localStore'

/** Set once the welcome tour was closed, so it shows only on the very first visit. */
export const INTRO_SEEN_KEY = 'lesenest/intro-seen'

/**
 * Whether the welcome tour should open by itself: only on a first visit. Someone who already has a
 * library in this browser is not new, so the tour stays closed for them too.
 */
export function shouldShowIntro(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  if (!storage) return false
  try {
    return storage.getItem(INTRO_SEEN_KEY) === null && storage.getItem(GUEST_KEY) === null
  } catch {
    return false
  }
}

export function markIntroSeen(storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(INTRO_SEEN_KEY, '1')
  } catch {
    // Storage unavailable (private mode): the tour may show again next time.
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
