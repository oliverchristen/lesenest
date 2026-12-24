import { useSyncExternalStore } from 'react'

/**
 * Tells when a newer Lesenest is online than the one this page runs. A tab or the installed app can stay open for
 * days, and only a reload brings the new version. The build writes its commit into `version.txt` (see
 * vite.config.ts); the page compares it with its own when it opens, comes back to the front or online, and every
 * few minutes while it is in front.
 */
const EVERY = 5 * 60_000
/** Switching between tabs does not ask again within this time. */
const PAUSE = 10_000
/** After a failed check: a phone just woken up often says it is online before its connection works. */
const RETRY = 15_000

/** The newer version in the answer, or null: the same one, or no commit (such as an error page). */
export function newerVersion(answer: string, own: string): string | null {
  const id = answer.trim()
  // A commit has 40 digits (SHA-1) or 64 (SHA-256, as in this repository).
  return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(id) && id !== own ? id : null
}

let newer: string | null = null
/** The version whose note the reader closed; the next one shows a note again. */
let closed: string | null = null
let last = -Infinity
let retry: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

async function check(): Promise<void> {
  if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < PAUSE) return
  last = Date.now()
  clearTimeout(retry)
  try {
    const response = await fetch('./version.txt', { cache: 'no-store', signal: AbortSignal.timeout(RETRY) })
    if (!response.ok) return
    newer = newerVersion(await response.text(), __BUILD__)
    notify()
  } catch {
    last = -Infinity
    retry = setTimeout(() => void check(), RETRY)
  }
}

/** Starts the checks. */
export function watchVersion(): void {
  const run = () => void check()
  document.addEventListener('visibilitychange', run)
  window.addEventListener('pageshow', run)
  window.addEventListener('online', run)
  setInterval(run, EVERY)
  run()
}

/** Closes the note for this version. */
export function closeNewVersion(): void {
  closed = newer
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** True while a newer version is online and its note has not been closed. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(subscribe, () => newer !== null && newer !== closed, () => false)
}
