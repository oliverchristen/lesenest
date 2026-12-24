import { afterEach, describe, expect, it, vi } from 'vitest'
import { FrameWatch, LOWEST, QualityPilot, initialQuality, storeQuality, storedQuality } from './quality'

describe('initialQuality', () => {
  it('starts high on a desktop that reports nothing', () => {
    expect(initialQuality({ touch: false })).toBe(0)
  })
  it('starts a step lower on phones', () => {
    expect(initialQuality({ cores: 8, memory: 8, touch: true })).toBe(1)
  })
  it('starts lower on few cores or little memory', () => {
    expect(initialQuality({ cores: 4, touch: false })).toBe(1)
    expect(initialQuality({ memory: 4, touch: false })).toBe(1)
    expect(initialQuality({ cores: 2, touch: false })).toBe(2)
    expect(initialQuality({ memory: 1, touch: true })).toBe(2)
  })
})

describe('FrameWatch', () => {
  /** Averages of all windows that ended. */
  const feed = (watch: FrameWatch, dt: number, frames: number) => {
    const averages: number[] = []
    for (let i = 0; i < frames; i += 1) {
      const average = watch.add(dt)
      if (average !== null) averages.push(average)
    }
    return averages
  }

  it('averages a window of three seconds after two seconds of warm-up', () => {
    const watch = new FrameWatch()
    expect(feed(watch, 1 / 20, 98)).toEqual([])
    expect(feed(watch, 1 / 20, 5)[0]).toBeCloseTo(1 / 20)
  })
  it('also measures a room that draws only two frames a second', () => {
    expect(feed(new FrameWatch(), 0.5, 12)[0]).toBeCloseTo(0.5)
  })
  it('notices a room that hangs for seconds at a time', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 180)
    expect(watch.add(2)).toBeNull()
    expect(watch.add(3)).toBe(Infinity)
  })
  it('lets a single hitch pass, such as shaders compiling', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 180)
    watch.add(1.5)
    for (const average of feed(watch, 1 / 60, 600)) expect(average).toBeCloseTo(1 / 60)
  })
  it('ignores very long gaps such as a sleeping device', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 120)
    expect(feed(watch, 60, 5)).toEqual([])
  })
})

describe('QualityPilot', () => {
  it('stays where it is at 60 frames per second', () => {
    const pilot = new QualityPilot(1)
    for (let i = 0; i < 5; i += 1) expect(pilot.judge(1 / 60, true)).toBeNull()
    expect(pilot.climb()).toBe(false)
    expect(pilot.level).toBe(1)
  })
  it('steps down while the room is slow and gives up at the lowest level', () => {
    const pilot = new QualityPilot(1)
    for (const fps of [5, 6, 8]) expect(pilot.judge(1 / fps, true)).toBe('change')
    expect(pilot.level).toBe(LOWEST)
    expect(pilot.judge(1 / 10, true)).toBe('give-up')
  })
  it('keeps the sharp picture when the browser holds the frame rate at 30', () => {
    const pilot = new QualityPilot(1)
    expect(pilot.judge(1 / 30, true)).toBe('change')
    expect(pilot.level).toBe(2)
    expect(pilot.judge(1 / 30, true)).toBe('change')
    expect(pilot.level).toBe(1)
    expect(pilot.judge(1 / 30, true)).toBeNull()
    expect(pilot.judge(1 / 15, true)).toBe('change')
  })
  it('climbs back after two smooth windows, but not to a level that failed', () => {
    const pilot = new QualityPilot(1, { level: 4, failed: 1, capped: false })
    pilot.judge(1 / 60, true)
    expect(pilot.climb()).toBe(false)
    pilot.judge(1 / 60, true)
    expect(pilot.climb()).toBe(true)
    pilot.judge(1 / 60, true)
    pilot.judge(1 / 60, true)
    expect(pilot.climb()).toBe(true)
    pilot.judge(1 / 60, true)
    pilot.judge(1 / 60, true)
    expect(pilot.climb()).toBe(false)
    expect(pilot.level).toBe(2)
  })
  it('does not climb on frames that were partly skipped', () => {
    const pilot = new QualityPilot(1, { level: 3, failed: -1, capped: false })
    for (let i = 0; i < 4; i += 1) pilot.judge(1 / 60, false)
    expect(pilot.climb()).toBe(false)
  })
})

describe('storedQuality', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('remembers a level for a week and forgets what older versions stored', () => {
    const store = new Map([['lesenest/room-quality', '3']])
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })
    expect(storedQuality()).toBeNull()
    expect(store.size).toBe(0)
    const memory = { level: 2 as const, failed: 1, capped: false }
    storeQuality(memory, 0)
    expect(storedQuality(1000)).toEqual(memory)
    expect(storedQuality(8 * 24 * 60 * 60 * 1000)).toBeNull()
  })
})
