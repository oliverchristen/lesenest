import { describe, expect, it } from 'vitest'
import { LINE_HEIGHT, clothFor, fitTitle, letteringContrast, spineLook, spineWidth } from './spineLook'

const measure = (text: string, size: number) => text.length * size * 0.55

describe('spineWidth', () => {
  it('grows with the number of pages', () => {
    const widths = [120, 200, 350, 600, 900].map(spineWidth)
    expect(widths).toEqual([...widths].sort((a, b) => a - b))
    expect(new Set(widths).size).toBe(widths.length)
  })

  it('stays within bounds and treats an unknown page count as an average book', () => {
    expect(spineWidth(5)).toBe(38)
    expect(spineWidth(5000)).toBe(112)
    expect(spineWidth(undefined)).toBe(spineWidth(250))
    expect(spineWidth(0)).toBe(spineWidth(250))
  })
})

describe('spineLook', () => {
  it('is the same every time for a book', () => {
    expect(spineLook({ id: 'dnb:1', pages: 300 })).toEqual(spineLook({ id: 'dnb:1', pages: 300 }))
  })

  it('keeps the lettering readable on every cloth', () => {
    for (let i = 0; i < 300; i += 1) expect(letteringContrast(clothFor(`dnb:${i}`))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('fitTitle', () => {
  it('sets a short title large on one line', () => {
    expect(fitTitle('Tschick', 130, 30, measure)).toEqual({ lines: ['Tschick'], fontSize: 19, author: false })
  })

  it('shows a longer title in full on several lines', () => {
    const title = 'Fünf Freunde erforschen die Schatzinsel'
    const text = fitTitle(title, 146, 34, measure)
    expect(text.lines.join(' ')).toBe(title)
    expect(text.lines.length * text.fontSize * LINE_HEIGHT).toBeLessThanOrEqual(34)
    for (const line of text.lines) expect(measure(line, text.fontSize)).toBeLessThanOrEqual(146)
  })

  it('cuts only what is too long at the smallest size, and says so', () => {
    const text = fitTitle('Das unglaublich lange Leben der Donaudampfschifffahrtsgesellschaft und ihrer Kapitäne', 130, 28, measure)
    expect(text.lines).toHaveLength(2)
    expect(text.lines[1].endsWith('…')).toBe(true)
    for (const line of text.lines) expect(measure(line, text.fontSize)).toBeLessThanOrEqual(130)
  })

  it('names the author only where the title leaves room', () => {
    expect(fitTitle('Tschick', 130, 46, measure, true).author).toBe(true)
    expect(fitTitle('Tschick', 130, 28, measure, true).author).toBe(false)
  })
})
