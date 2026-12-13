import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { BEAM_SPACING, CORRIDOR_END, CRATE, LAMP_SPACING, LOOP_PERIOD, LOOP_UNITS, TABLE, TABLE_SPOTS, UNIT_WIDTH, VIEW_DISTANCE, bookSize, computeLayout, decorUnit, lampWindow, loopShift, loopStartUnits, tableBooks, tableToWorld, unitsPerWall } from './layout'

describe('computeLayout', () => {
  it('puts shelves on alternating walls', () => {
    const layout = computeLayout([shelf('crime'), shelf('novel'), shelf('comic')], [])
    expect(layout.shelves.map((s) => s.wall)).toEqual(['left', 'right', 'left'])
  })

  it('places shelved books upright and unsorted books in the crate', () => {
    const books = [
      libraryBook({ id: 'a', shelfId: 'shelf-crime' }),
      libraryBook({ id: 'b', shelfId: null }),
    ]
    const layout = computeLayout([shelf('crime')], books)
    expect(layout.books.get('a')?.lying).toBe(false)
    expect(layout.books.get('b')).toMatchObject({ x: CRATE.x, lying: true })
  })

  it('lays wish-list and currently read books on the table by the armchair', () => {
    const books = [
      libraryBook({ id: 'wish', status: 'wantToRead', shelfId: 'shelf-crime' }),
      libraryBook({ id: 'reading', status: 'reading', shelfId: 'shelf-crime' }),
    ]
    const layout = computeLayout([shelf('crime')], books)
    for (const id of ['wish', 'reading']) {
      const target = layout.books.get(id)!
      expect(target.lying).toBe(true)
      expect(Math.hypot(target.x - TABLE.x, target.z - TABLE.z)).toBeLessThan(0.3)
      expect(target.y).toBeGreaterThan(TABLE.top)
    }
  })

  it('adds an empty inviting unit after the shelves only when asked', () => {
    expect(computeLayout([], []).invite).toBeNull()
    const empty = computeLayout([], [], true)
    expect(empty.invite).toMatchObject({ wall: 'left', start: 0, units: 1 })
    expect(empty.used.left).toBeCloseTo(UNIT_WIDTH)
    const two = computeLayout([shelf('crime'), shelf('novel')], [], true)
    expect(two.invite).toMatchObject({ wall: 'left', start: UNIT_WIDTH })
  })

  it('tells where each book is', () => {
    const books = [
      libraryBook({ id: 'a', shelfId: 'shelf-crime' }),
      libraryBook({ id: 'b', shelfId: null }),
      libraryBook({ id: 'c', status: 'reading', shelfId: 'shelf-crime' }),
    ]
    const layout = computeLayout([shelf('crime')], books)
    expect(layout.books.get('a')).toMatchObject({ place: 'shelf', shelfId: 'shelf-crime' })
    expect(layout.books.get('b')?.place).toBe('crate')
    expect(layout.books.get('c')?.place).toBe('table')
  })

  it('grows a shelf by a unit when its rows are full', () => {
    const many = Array.from({ length: 60 }, (_, i) => libraryBook({ id: `b${i}`, shelfId: 'shelf-crime', pages: 400 }))
    const [slot] = computeLayout([shelf('crime')], many).shelves
    expect(slot.units).toBeGreaterThan(1)
  })
})

describe('table', () => {
  it('keeps the book being read clear of the cup and the wish-list stack', () => {
    const reading = libraryBook({ id: 'r', status: 'reading', pages: 900 })
    const halfLength = bookSize(reading).height / 2
    expect(TABLE_SPOTS.reading + halfLength).toBeLessThan(TABLE_SPOTS.cup - 0.075)
    expect(TABLE_SPOTS.reading - halfLength).toBeGreaterThan(TABLE_SPOTS.stack + bookSize(reading).depth / 2)
  })

  it('maps the table centre to its world position', () => {
    expect(tableToWorld(0, 0)).toEqual({ x: TABLE.x, z: TABLE.z })
  })
})

describe('tableBooks', () => {
  it('limits how many books lie on the table', () => {
    const wishes = Array.from({ length: 10 }, (_, i) => libraryBook({ id: `w${i}`, status: 'wantToRead' }))
    expect(tableBooks(wishes)).toHaveLength(6)
  })
})

describe('endless corridor', () => {
  it('repeats on a whole number of beams and lamps', () => {
    expect(Number.isInteger(Math.round(LOOP_PERIOD / BEAM_SPACING * 1e6) / 1e6)).toBe(true)
    expect(Number.isInteger(Math.round(LOOP_PERIOD / LAMP_SPACING * 1e6) / 1e6)).toBe(true)
  })

  it('starts the loop after the user shelves, on a whole period', () => {
    expect(loopStartUnits({ left: 0, right: 0 })).toBe(LOOP_UNITS)
    expect(loopStartUnits({ left: 31 * UNIT_WIDTH, right: 2 })).toBe(2 * LOOP_UNITS)
  })

  it('moves the camera back a period when too deep and forward again on the way back', () => {
    const start = LOOP_UNITS
    const near = -start * UNIT_WIDTH - VIEW_DISTANCE
    const far = near - LOOP_PERIOD
    expect(loopShift(far + 0.1, start, 0)).toBe(0)
    expect(loopShift(far - 0.1, start, 0)).toBe(1)
    expect(loopShift(far - LOOP_PERIOD - 0.1, start, 0)).toBe(2)
    // Walking back: only as many periods as were taken.
    expect(loopShift(near + 0.1, start, 0)).toBe(0)
    expect(loopShift(near + 0.1, start, 3)).toBe(-1)
  })

  it('makes the way back exactly as long as the way in', () => {
    const start = LOOP_UNITS
    let z = 0, periods = 0, walked = 0
    const walk = (dz: number) => {
      for (let i = 0; i < Math.abs(dz) * 10; i += 1) {
        z += Math.sign(dz) * 0.1
        walked += 0.1
        const shift = loopShift(z, start, periods)
        z += shift * LOOP_PERIOD
        periods += shift
      }
    }
    walk(-200)
    const deep = walked
    walk(200)
    expect(walked - deep).toBeCloseTo(200)
    expect(periods).toBe(0)
    expect(z).toBeCloseTo(0)
  })

  it('builds enough corridor to see the view distance from the furthest camera position', () => {
    for (const start of [LOOP_UNITS, 2 * LOOP_UNITS]) {
      const furthest = -start * UNIT_WIDTH - VIEW_DISTANCE - LOOP_PERIOD
      expect(-unitsPerWall(start) * UNIT_WIDTH).toBeLessThanOrEqual(furthest - VIEW_DISTANCE)
      expect(CORRIDOR_END).toBeLessThanOrEqual(furthest - VIEW_DISTANCE)
    }
  })

  it('gives units one period apart the same old books', () => {
    expect(decorUnit(10, 30)).toBe(10)
    expect(decorUnit(35, 30)).toBe(35)
    expect(decorUnit(65, 30)).toBe(35)
  })

  it('keeps each lamp on the same light while the window slides', () => {
    const near = new Map(lampWindow(-20, 4, 10))
    const further = new Map(lampWindow(-22.7, 4, 10))
    for (const [lamp, light] of further) if (near.has(lamp)) expect(near.get(lamp)).toBe(light)
    // One period further, the same lights sit on the matching lamps.
    const shifted = lampWindow(-20 - LOOP_PERIOD, 4, 10)
    expect(shifted.map(([, light]) => light).sort()).toEqual([...near.values()].sort())
  })
})
