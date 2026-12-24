import type { LibraryBook } from '../types'
import { PERSONAL_FROM } from '../suggestions/taste'

/**
 * The guide that fills an empty library step by step: first one book, then enough for «For you» to
 * learn the reader's taste, then now and then a small nudge. Pure, so every step is unit-tested.
 */

/** Books it takes before suggestions become personal. */
export const TASTE_GOAL = PERSONAL_FROM

/** Library sizes that bring a new piece of decoration into the room, in this order. */
export const MILESTONES = [5, 10, 25, 50, 100, 250, 500] as const
export const DECOR = ['globe', 'lights', 'clock', 'armchair', 'ladder', 'chandelier', 'gallery'] as const
export type Decor = (typeof DECOR)[number]

/** How many pieces of decoration a library of this size has earned. */
export function decorLevel(count: number): number {
  return MILESTONES.filter((m) => count >= m).length
}

export type Nudge = 'reading' | 'suggestion'

export type GuideStep =
  | { kind: 'first' }
  | { kind: 'taste'; count: number; goal: number }
  | { kind: 'unlocked' }
  | { kind: 'milestone'; at: number; decor: Decor }
  | { kind: 'nudge'; nudge: Nudge }

export interface GuideMemory {
  /** The note that «For you» is now personal was shown. */
  unlockSeen: boolean
  /** Milestones already celebrated. */
  milestonesSeen: number[]
  /** Day the first-book card or a nudge was last put away; both rest for the rest of that day. */
  nudgeRest: string | null
}

/** What a reader who arrives with a library already gets: nothing to celebrate that happened before. */
export function initialMemory(count: number): GuideMemory {
  return { unlockSeen: count >= TASTE_GOAL, milestonesSeen: MILESTONES.filter((m) => count >= m), nudgeRest: null }
}

/** Books the reader could be reading: owned, not finished and not already open. */
export function readingCandidates(books: LibraryBook[]): LibraryBook[] {
  return books.filter((b) => b.status === 'none' || b.status === 'wantToRead')
}

/** The single step to show now, or null when the guide stays quiet. */
export function guideStep(books: LibraryBook[], memory: GuideMemory, day: string, hasSuggestion: boolean): GuideStep | null {
  const count = books.length
  if (count === 0) return memory.nudgeRest === day ? null : { kind: 'first' }
  if (count < TASTE_GOAL) return { kind: 'taste', count, goal: TASTE_GOAL }
  if (!memory.unlockSeen) return { kind: 'unlocked' }
  const due = MILESTONES.map((at, i) => ({ at, decor: DECOR[i] })).filter(({ at }) => count >= at && !memory.milestonesSeen.includes(at))
  if (due.length) return { kind: 'milestone', ...due[due.length - 1] }
  if (memory.nudgeRest === day) return null
  if (!books.some((b) => b.status === 'reading') && readingCandidates(books).length) return { kind: 'nudge', nudge: 'reading' }
  if (hasSuggestion) return { kind: 'nudge', nudge: 'suggestion' }
  return null
}

/** The memory after the reader put the shown step away. */
export function dismissStep(memory: GuideMemory, step: GuideStep, day: string): GuideMemory {
  switch (step.kind) {
    case 'unlocked':
      return { ...memory, unlockSeen: true }
    case 'milestone':
      // Celebrating the biggest one also covers smaller ones reached at the same time.
      return { ...memory, milestonesSeen: [...new Set([...memory.milestonesSeen, ...MILESTONES.filter((m) => m <= step.at)])] }
    case 'first':
    case 'nudge':
      return { ...memory, nudgeRest: day }
    default:
      return memory
  }
}

const KEY = 'lesenest/guide'

export function loadGuideMemory(count: number, storage: Pick<Storage, 'getItem'> | null = safeStorage()): GuideMemory {
  try {
    const raw = storage?.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuideMemory>
      return {
        unlockSeen: Boolean(parsed.unlockSeen),
        milestonesSeen: Array.isArray(parsed.milestonesSeen) ? parsed.milestonesSeen.filter((m) => typeof m === 'number') : [],
        nudgeRest: typeof parsed.nudgeRest === 'string' ? parsed.nudgeRest : null,
      }
    }
  } catch {
    // Unreadable: start as for a new visitor with this library.
  }
  return initialMemory(count)
}

export function saveGuideMemory(memory: GuideMemory, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(memory))
  } catch {
    // Not stored: the guide may repeat a note next time.
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
