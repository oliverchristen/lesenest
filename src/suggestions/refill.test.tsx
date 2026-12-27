// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book } from '../types'
import { suggestFromOpenLibrary } from './openLibrary'
import { workKey } from './taste'
import { useSuggestions, type SuggestionsState } from './useSuggestions'

vi.mock('./openLibrary', () => ({ suggestFromOpenLibrary: vi.fn(), findSuggestedBook: vi.fn() }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const book = (title: string): Book => ({ id: title, title, authors: ['Ann Author'], subjects: [], languages: [], freeToRead: false })
const search = vi.mocked(suggestFromOpenLibrary)
const none: never[] = []

const seen: { state?: SuggestionsState } = {}
let root: Root
function Probe({ dismissed }: { dismissed: string[] }) {
  const list = dismissed.map((title) => ({ title, author: 'Ann Author' }))
  const state = useSuggestions(none, 'en', null, { keys: new Set(dismissed.map((t) => workKey(book(t)))), list })
  useEffect(() => { seen.state = state })
  return null
}
const show = (...dismissed: string[]) => act(async () => root.render(<Probe dismissed={dismissed} />))
const titles = () => seen.state!.items.map((s) => s.book.title)

beforeEach(async () => {
  search.mockReset()
  search.mockResolvedValueOnce({ kind: 'classics', books: ['a', 'b', 'c', 'd', 'e'].map(book) })
  root = createRoot(document.createElement('div'))
  await show()
})
afterEach(async () => {
  await act(async () => root.unmount())
  localStorage.clear()
})

describe('suggestions after a dismissal', () => {
  it('moves the next one up without a new search while enough are left', async () => {
    await show('a')
    expect(titles()).toEqual(['b', 'c', 'd', 'e'])
    expect(search).toHaveBeenCalledTimes(1)
  })

  it('looks for more when few are left, and keeps the order for «Undo»', async () => {
    search.mockResolvedValueOnce({ kind: 'classics', books: ['f', 'g'].map(book) })
    await show('a', 'b')
    expect(titles()).toEqual(['c', 'd', 'e', 'f', 'g'])
    expect(search.mock.calls[1][3]).toEqual(new Set(['a', 'b', 'c', 'd', 'e'].map((t) => workKey(book(t)))))
    await show('a')
    expect(titles()).toEqual(['b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('asks once per dismissal when the catalogue has nothing more', async () => {
    search.mockResolvedValue({ kind: 'classics', books: [] })
    await show('a', 'b', 'c', 'd', 'e')
    await show('a', 'b', 'c', 'd', 'e')
    expect(search).toHaveBeenCalledTimes(2)
    expect(seen.state!.status).toBe('ready')
    expect(titles()).toEqual([])
  })

  it('keeps what is left when the search fails', async () => {
    search.mockRejectedValue(new Error('offline'))
    await show('a', 'b', 'c')
    expect(titles()).toEqual(['d', 'e'])
    expect(seen.state!.status).toBe('ready')
  })
})
