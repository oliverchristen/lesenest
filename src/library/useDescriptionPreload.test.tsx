// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { libraryBook } from '../test/factories'
import type { LibraryBook } from '../types'
import { likelyFirst, useDescriptionPreload } from './useDescriptionPreload'

const { preloadDescriptions } = vi.hoisted(() => ({ preloadDescriptions: vi.fn() }))
vi.mock('../api/openLibrary', () => ({ preloadDescriptions, hasDescription: (b: LibraryBook) => b.id === 'known', lacksText: () => false }))
vi.mock('../api/bookText', () => ({ preloadBookTexts: () => Promise.resolve() }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const books = ['known', 'a', 'b', 'c'].map((id) => libraryBook({ id }))
const batches = () => preloadDescriptions.mock.calls.map(([batch]) => (batch as LibraryBook[]).map((b) => b.id))

function Probe({ waiting }: { waiting: boolean }) {
  useDescriptionPreload({ books, syncStatus: 'local' }, waiting)
  return null
}

async function visit(waiting: boolean) {
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Probe waiting={waiting} />))
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  await act(async () => root.unmount())
}

beforeEach(() => {
  vi.useFakeTimers()
  preloadDescriptions.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('useDescriptionPreload', () => {
  it('fetches what is not known yet, batch by batch', async () => {
    preloadDescriptions.mockImplementation(async (queue: LibraryBook[]) => queue.slice(2))
    await visit(false)
    expect(batches()).toEqual([['a', 'b', 'c'], ['c']])
  })

  it('waits for the way in and gives up for this visit when the catalogue fails', async () => {
    preloadDescriptions.mockRejectedValue(new Error('down'))
    await visit(true)
    expect(batches()).toEqual([])
    await visit(false)
    expect(batches()).toHaveLength(1)
  })

  it('starts with what the reader is reading, then the newest books', () => {
    const shelf = [
      libraryBook({ id: 'old', addedAt: '2026-01-01' }), libraryBook({ id: 'read', status: 'read', addedAt: '2026-12-01' }),
      libraryBook({ id: 'new', addedAt: '2026-06-01' }), libraryBook({ id: 'reading', status: 'reading', addedAt: '2025-01-01' }),
    ]
    expect(likelyFirst(shelf).map((b) => b.id)).toEqual(['reading', 'new', 'old', 'read'])
  })
})
