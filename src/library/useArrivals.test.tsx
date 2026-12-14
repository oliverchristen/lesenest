// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import type { LibraryBook } from '../types'
import { newArrivals, useArrivals, type Arrivals } from './useArrivals'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => localStorage.clear())

function renderArrivals(books: LibraryBook[], key: string, quiet = false) {
  const ref: { current: Arrivals | null } = { current: null }
  function Probe(props: { books: LibraryBook[]; libraryKey: string; quiet: boolean }) {
    ref.current = useArrivals(props.books, props.libraryKey, props.quiet)
    return null
  }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Probe books={books} libraryKey={key} quiet={quiet} />))
  return {
    arrivals: () => ref.current!,
    show: (next: LibraryBook[], nextKey: string, nextQuiet = false) => act(() => root.render(<Probe books={next} libraryKey={nextKey} quiet={nextQuiet} />)),
    unmount: () => act(() => root.unmount()),
  }
}

describe('newArrivals', () => {
  const a = libraryBook({ id: 'a', addedAt: '2026-12-01T00:00:00Z' })
  const b = libraryBook({ id: 'b', addedAt: '2026-12-03T00:00:00Z' })
  const c = libraryBook({ id: 'c', addedAt: '2026-12-02T00:00:00Z' })

  it('finds the books added since the library was last seen, newest first', () => {
    expect(newArrivals([a, b, c], new Set(['a']))).toEqual({ ids: new Set(['b', 'c']), latest: 'b' })
  })

  it('lets nothing arrive on a first visit or when a whole library loads at once', () => {
    expect(newArrivals([a, b], null).latest).toBeNull()
    const many = Array.from({ length: 6 }, (_, i) => libraryBook({ id: `m${i}` }))
    expect(newArrivals(many, new Set()).latest).toBeNull()
  })
})

describe('useArrivals', () => {
  const a = libraryBook({ id: 'a', addedAt: '2026-12-01T00:00:00Z' })
  const b = libraryBook({ id: 'b', addedAt: '2026-12-03T00:00:00Z' })
  const account = 'lesenest/account/user-1'

  it('lets nothing arrive when a reload shows the empty guest library before the account', () => {
    // First visit of the account: both books are on screen and remembered.
    renderArrivals([a, b], account).unmount()

    // Reload: the account is restored a moment later, so the guest library comes first.
    const view = renderArrivals([], 'my-library/v1')
    view.show([a, b], account)
    expect(view.arrivals().ids.size).toBe(0)
    expect(view.arrivals().latest).toBeNull()
  })

  it('still lets books added on another device arrive when the account shows up', () => {
    renderArrivals([a], account).unmount()
    const view = renderArrivals([], 'my-library/v1')
    view.show([a, b], account)
    expect(view.arrivals()).toEqual({ ids: new Set(['b']), latest: 'b' })
  })

  it('lets a book added while the library is open arrive', () => {
    const view = renderArrivals([a], account)
    view.show([a, b], account)
    expect(view.arrivals()).toEqual({ ids: new Set(['b']), latest: 'b' })
  })

  it('lets nothing arrive when the app starts with a book the library has not shown yet', () => {
    renderArrivals([a], account).unmount()
    expect(renderArrivals([a, b], account, true).arrivals().latest).toBeNull()
  })

  it('lets nothing arrive while the app starts, also books added on another device', () => {
    renderArrivals([a], account).unmount()
    const view = renderArrivals([], 'my-library/v1', true)
    view.show([a, b], account, true)
    expect(view.arrivals().latest).toBeNull()
    // Once started, the loaded books count as seen; only books added now arrive.
    view.show([a, b], account)
    expect(view.arrivals().latest).toBeNull()
    const c = libraryBook({ id: 'c', addedAt: '2026-12-04T00:00:00Z' })
    view.show([a, b, c], account)
    expect(view.arrivals()).toEqual({ ids: new Set(['c']), latest: 'c' })
  })
})
