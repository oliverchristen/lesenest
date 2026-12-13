/** Small hidden surprises (easter eggs): the rules that decide when they show up. */

/** Seconds without any input before the cat on the window sill falls asleep. */
export const CAT_SLEEP_AFTER = 120

/** Taps on a shelf, within DOMINO_WINDOW_MS, that knock its books over like dominoes. */
export const DOMINO_TAPS = 5
export const DOMINO_WINDOW_MS = 3000

/** April Fools' Day, in the reader's own time zone. */
export function isAprilFools(now: Date): boolean {
  return now.getMonth() === 3 && now.getDate() === 1
}

const APRIL_KEY = 'lesenest/april-fools-righted'

/** Whether the upside-down books were already put right this year. */
export function aprilFoolsRighted(now: Date): boolean {
  try {
    return localStorage.getItem(APRIL_KEY) === String(now.getFullYear())
  } catch {
    return false
  }
}

export function rememberAprilFoolsRighted(now: Date): void {
  try { localStorage.setItem(APRIL_KEY, String(now.getFullYear())) } catch { /* not stored */ }
}

/**
 * How many years a book has lived in the library, when today is the day it moved in; otherwise null.
 * Catalogues only know the year a book came out, not the day, so its birthday is the day it was added.
 * A book added on 29 February celebrates on 28 February in other years.
 */
export function bookBirthday(addedAt: string, now: Date): number | null {
  const added = new Date(addedAt)
  if (Number.isNaN(added.getTime())) return null
  const years = now.getFullYear() - added.getFullYear()
  if (years < 1) return null
  let month = added.getMonth()
  let day = added.getDate()
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  if (month === 1 && day === 29 && !leap(now.getFullYear())) day = 28
  return now.getMonth() === month && now.getDate() === day ? years : null
}

export type SearchEgg = 'lesenest' | 'fondue'

/** A search word that hides a surprise. */
export function searchEgg(text: string): SearchEgg | null {
  const word = text.trim().toLowerCase().replace(/[^a-zäöü]/g, '')
  if (word === 'lesenest') return 'lesenest'
  if (word === 'fondue') return 'fondue'
  return null
}

/** Keeps the times of recent taps and says when enough came quickly enough. */
export function countTaps(taps: number[], now: number, needed = DOMINO_TAPS, windowMs = DOMINO_WINDOW_MS): { taps: number[]; fired: boolean } {
  const recent = [...taps.filter((t) => now - t < windowMs), now]
  return recent.length >= needed ? { taps: [], fired: true } : { taps: recent, fired: false }
}

const DOMINO_LEAN = 0.42
const DOMINO_STEP = 0.09
const DOMINO_FALL = 0.22
const DOMINO_HOLD = 0.9
const DOMINO_RISE = 0.3
const DOMINO_RISE_STEP = 0.06

function easeOutBack(t: number): number {
  const c = 1.7
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

/** Seconds the whole row of dominoes takes, from the first push until the last book stands again. */
export function dominoDuration(count: number): number {
  return DOMINO_STEP * (count - 1) + DOMINO_FALL + DOMINO_HOLD + DOMINO_RISE_STEP * (count - 1) + DOMINO_RISE
}

/**
 * How far book `index` of `count` leans `t` seconds after the push: they fall one after the other,
 * rest against each other for a moment and then stand up again, the last one first.
 */
export function dominoLean(t: number, index: number, count: number): number {
  const fall = (t - index * DOMINO_STEP) / DOMINO_FALL
  if (fall <= 0) return 0
  const fallen = DOMINO_STEP * (count - 1) + DOMINO_FALL + DOMINO_HOLD
  const rise = (t - fallen - (count - 1 - index) * DOMINO_RISE_STEP) / DOMINO_RISE
  if (rise >= 1) return 0
  if (rise > 0) return DOMINO_LEAN * (1 - rise * rise * (3 - 2 * rise))
  return DOMINO_LEAN * easeOutBack(Math.min(1, fall))
}
