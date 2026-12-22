// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findPageCount } from '../api/pageCount'
import { GUEST_KEY } from '../storage/localStore'
import { libraryBook } from '../test/factories'
import { useLibrary } from './useLibrary'
import { usePageCounts } from './usePageCounts'

vi.mock('../api/pageCount', () => ({ findPageCount: vi.fn() }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Probe() {
  usePageCounts(useLibrary())
  return null
}

async function visit() {
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Probe />))
  for (let i = 0; i < 5; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  await act(async () => root.unmount())
}

const stored = () => (JSON.parse(localStorage.getItem(GUEST_KEY)!) as { books: { id: string; pages?: number }[] }).books.map((b) => [b.id, b.pages])
const lookedUp = () => vi.mocked(findPageCount).mock.calls.map(([book]) => book.id)

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(findPageCount).mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('usePageCounts', () => {
  it('fills in missing counts batch by batch and leaves known ones alone', async () => {
    const books = [libraryBook({ id: 'known', pages: 100 }), ...Array.from({ length: 6 }, (_, i) => libraryBook({ id: `b${i}` }))]
    localStorage.setItem(GUEST_KEY, JSON.stringify({ version: 2, books, shelves: [] }))
    vi.mocked(findPageCount).mockResolvedValue(300)
    await visit()
    expect(stored()).toEqual([['known', 100], ...Array.from({ length: 6 }, (_, i) => [`b${i}`, 300])])
    expect(lookedUp()).toHaveLength(6)
  })

  it('asks again on the next visit after a failure, but not for a count nobody knows', async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ version: 2, books: [libraryBook({ id: 'unknown' }), libraryBook({ id: 'offline' })], shelves: [] }))
    vi.mocked(findPageCount).mockImplementation(async (book) => {
      if (book.id === 'offline') throw new Error('offline')
      return undefined
    })
    await visit()
    expect(lookedUp()).toEqual(['unknown', 'offline'])
    await visit()
    expect(lookedUp()).toEqual(['unknown', 'offline', 'offline'])
  })
})
