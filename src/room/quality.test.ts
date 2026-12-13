import { describe, expect, it } from 'vitest'
import { FrameWatch, initialQuality, startsFlat } from './quality'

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
  const feed = (watch: FrameWatch, dt: number, frames: number) => {
    let slow = false
    for (let i = 0; i < frames; i += 1) slow = watch.add(dt) || slow
    return slow
  }

  it('stays quiet at 60 frames per second', () => {
    expect(feed(new FrameWatch(), 1 / 60, 1200)).toBe(false)
  })
  it('reports a steady 20 frames per second after two seconds of warm-up and three of watching', () => {
    const watch = new FrameWatch()
    expect(feed(watch, 1 / 20, 40)).toBe(false)
    expect(feed(watch, 1 / 20, 58)).toBe(false)
    expect(feed(watch, 1 / 20, 3)).toBe(true)
  })
  it('also notices a room that draws only two frames a second', () => {
    expect(feed(new FrameWatch(), 0.5, 12)).toBe(true)
  })
  it('notices a room that hangs for seconds at a time', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 180)
    expect(watch.add(2)).toBe(false)
    expect(watch.add(3)).toBe(true)
  })
  it('lets a single hitch pass, such as shaders compiling', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 180)
    watch.add(1.5)
    expect(feed(watch, 1 / 60, 600)).toBe(false)
  })
  it('ignores very long gaps such as a sleeping device', () => {
    const watch = new FrameWatch()
    feed(watch, 1 / 60, 120)
    expect(feed(watch, 60, 5)).toBe(false)
  })
})

describe('startsFlat', () => {
  it('starts weak phones on the flat shelves', () => {
    expect(startsFlat({ cores: 2, touch: true }, null)).toBe(true)
    expect(startsFlat({ cores: 8, touch: true }, 2)).toBe(true)
    expect(startsFlat({ cores: 8, memory: 8, touch: true }, null)).toBe(false)
    expect(startsFlat({ cores: 2, touch: false }, 2)).toBe(false)
  })
  it('starts any device on the flat shelves once the room was too slow even at its lowest level', () => {
    expect(startsFlat({ cores: 16, touch: false }, 3)).toBe(true)
    expect(startsFlat({ cores: 8, memory: 8, touch: true }, 3)).toBe(true)
  })
})
