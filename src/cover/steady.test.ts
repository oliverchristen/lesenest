import { describe, expect, it } from 'vitest'
import { SteadyWatcher } from './steady'

const cover = (shift = 0) => Array.from({ length: 64 }, (_, i) => ((i * 37 + shift) % 64) * 4)
const flat = (value: number) => Array.from({ length: 64 }, () => value)

describe('SteadyWatcher', () => {
  it('takes the photo once a book was held up and the picture then stays still', () => {
    const watcher = new SteadyWatcher(4)
    expect(watcher.push(flat(90))).toBe(false)
    expect(watcher.push(cover())).toBe(false) // a book comes into the frame
    const calm = [1, 2, 3, 4].map(() => watcher.push(cover()))
    expect(calm).toEqual([false, false, false, true])
  })

  it('never takes a picture that did not change, such as a face in front of a webcam', () => {
    const watcher = new SteadyWatcher(4)
    expect(Array.from({ length: 20 }, () => watcher.push(cover())).some(Boolean)).toBe(false)
  })

  it('waits while the book still moves, and ignores a plain surface', () => {
    const moving = new SteadyWatcher(4)
    moving.push(flat(90))
    expect([0, 5, 10, 15, 20, 25].map((s) => moving.push(cover(s))).some(Boolean)).toBe(false)
    const plain = new SteadyWatcher(4)
    plain.push(flat(20))
    expect(Array.from({ length: 8 }, () => plain.push(flat(200))).some(Boolean)).toBe(false)
  })
})
