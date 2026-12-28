import type { Description } from './openLibrary'

const KEY = 'lesenest/descriptions'
const DAY = 24 * 60 * 60 * 1000
/** A text rarely changes; a missing one may be added to the catalogue sooner. */
const KEEP_TEXT_MS = 60 * DAY
const KEEP_NONE_MS = 14 * DAY
const MAX_ENTRIES = 400
/** All texts together, in characters: the library itself needs its share of the browser's storage. */
const MAX_CHARS = 500_000

interface Entry {
  at: number
  /** null: the catalogue has no text for the book. */
  d: Description | null
}

let entries: Map<string, Entry> | null = null

function load(): Map<string, Entry> {
  if (entries) return entries
  entries = new Map()
  try {
    for (const [key, entry] of JSON.parse(localStorage.getItem(KEY) ?? '[]') as [string, Entry][]) {
      if (Date.now() - entry.at < (entry.d ? KEEP_TEXT_MS : KEEP_NONE_MS)) entries.set(key, entry)
    }
  } catch { /* nothing stored, or unreadable: start afresh */ }
  return entries
}

/** The description kept from an earlier visit (null: there is none), undefined when unknown or too old. */
export function storedDescription(key: string): Description | null | undefined {
  return load().get(key)?.d
}

/** Keeps descriptions for later visits, written in one go; the ones kept longest make room. */
export function storeDescriptions(found: Iterable<[string, Description | null]>): void {
  const all = load()
  for (const [key, d] of found) {
    all.delete(key)
    all.set(key, { at: Date.now(), d })
  }
  let chars = 0
  let count = 0
  const kept = [...all].reverse().filter(([, { d }]) => {
    chars += d?.text.length ?? 0
    count += 1
    return count <= MAX_ENTRIES && chars <= MAX_CHARS
  }).reverse()
  entries = new Map(kept)
  try { localStorage.setItem(KEY, JSON.stringify(kept)) } catch { /* not stored: asked for again next time */ }
}
