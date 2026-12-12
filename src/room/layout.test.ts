import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { CRATE, TABLE, TABLE_SPOTS, bookSize, computeLayout, tableBooks, tableToWorld } from './layout'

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
