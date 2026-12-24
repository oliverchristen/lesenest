import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { decorLevel, dismissStep, guideStep, initialMemory, loadGuideMemory, saveGuideMemory, type GuideMemory } from './guide'

const books = (n: number, status: 'none' | 'reading' | 'read' = 'none') =>
  Array.from({ length: n }, (_, i) => libraryBook({ id: `b${i}`, status }))
const fresh: GuideMemory = { unlockSeen: false, milestonesSeen: [], nudgeRest: null }
const DAY = '2026-12-13'

describe('guideStep', () => {
  it('asks for the first book, then counts towards personal suggestions', () => {
    expect(guideStep([], fresh, DAY, false)).toEqual({ kind: 'first' })
    expect(guideStep(books(2), fresh, DAY, false)).toEqual({ kind: 'taste', count: 2, goal: 3 })
  })

  it('lets the reader put the first-book card away for the day, but still counts the first books', () => {
    const rested = dismissStep(fresh, { kind: 'first' }, DAY)
    expect(guideStep([], rested, DAY, false)).toBeNull()
    expect(guideStep([], rested, '2026-12-14', false)).toEqual({ kind: 'first' })
    expect(guideStep(books(1), rested, DAY, false)).toEqual({ kind: 'taste', count: 1, goal: 3 })
  })

  it('announces «For you» once the goal is reached', () => {
    expect(guideStep(books(3), fresh, DAY, false)).toEqual({ kind: 'unlocked' })
    expect(guideStep(books(3, 'read'), { ...fresh, unlockSeen: true }, DAY, false)).toBeNull()
  })

  it('celebrates the biggest milestone reached, once', () => {
    const memory = { ...fresh, unlockSeen: true }
    expect(guideStep(books(5), memory, DAY, false)).toEqual({ kind: 'milestone', at: 5, decor: 'globe' })
    const step = guideStep(books(12), memory, DAY, false)!
    expect(step).toEqual({ kind: 'milestone', at: 10, decor: 'lights' })
    expect(guideStep(books(12, 'read'), dismissStep(memory, step, DAY), DAY, false)).toBeNull()
  })

  it('celebrates the big milestones with new furniture', () => {
    const memory = { ...fresh, unlockSeen: true, milestonesSeen: [5, 10, 25] }
    expect(guideStep(books(50, 'read'), memory, DAY, false)).toEqual({ kind: 'milestone', at: 50, decor: 'armchair' })
    expect(guideStep(books(500, 'read'), memory, DAY, false)).toEqual({ kind: 'milestone', at: 500, decor: 'gallery' })
  })

  it('asks what is being read, then offers a suggestion, and rests for the day when put away', () => {
    const memory = { ...fresh, unlockSeen: true }
    expect(guideStep(books(3), memory, DAY, true)).toEqual({ kind: 'nudge', nudge: 'reading' })
    expect(guideStep([...books(2), libraryBook({ id: 'r', status: 'reading' })], memory, DAY, true)).toEqual({ kind: 'nudge', nudge: 'suggestion' })
    const rested = dismissStep(memory, { kind: 'nudge', nudge: 'reading' }, DAY)
    expect(guideStep(books(3), rested, DAY, true)).toBeNull()
    expect(guideStep(books(3), rested, '2026-12-14', true)).toEqual({ kind: 'nudge', nudge: 'reading' })
  })
})

describe('memory', () => {
  it('does not celebrate what a returning reader already had', () => {
    expect(initialMemory(30)).toEqual({ unlockSeen: true, milestonesSeen: [5, 10, 25], nudgeRest: null })
    expect(initialMemory(0)).toEqual(fresh)
  })

  it('is stored and read back', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
    expect(loadGuideMemory(4, storage)).toEqual({ unlockSeen: true, milestonesSeen: [], nudgeRest: null })
    saveGuideMemory({ unlockSeen: false, milestonesSeen: [5], nudgeRest: DAY }, storage)
    expect(loadGuideMemory(4, storage)).toEqual({ unlockSeen: false, milestonesSeen: [5], nudgeRest: DAY })
  })

  it('counts decoration by milestones', () => {
    expect([0, 4, 5, 9, 10, 25, 49, 50, 100, 250, 499, 500, 900].map(decorLevel)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 6, 7, 7])
  })
})
