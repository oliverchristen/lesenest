// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { accountKey, GUEST_KEY } from '../storage/localStore'
import type { LibraryChanges, LibraryState, RemoteLibrary } from '../storage/types'
import { libraryBook } from '../test/factories'
import { useLibrary, type Library, type Remote } from './useLibrary'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function fakeRemote(server: LibraryState): Remote & { applied: LibraryChanges[] } {
  const applied: LibraryChanges[] = []
  const library: RemoteLibrary = {
    load: vi.fn(async () => structuredClone(server)),
    apply: vi.fn(async (changes: LibraryChanges) => {
      applied.push(changes)
    }),
  }
  return { accountId: 'user-1', library, applied }
}

async function renderLibrary(remote: Remote | null) {
  const ref: { current: Library | null } = { current: null }
  function Probe() {
    const library = useLibrary(remote)
    useEffect(() => {
      ref.current = library
    })
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Probe />))
  return { library: () => ref.current!, unmount: () => act(() => root.unmount()) }
}

afterEach(() => localStorage.clear())

describe('useLibrary with an account', () => {
  it('moves the guest library into the account once and uploads only what the server lacks', async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ version: 2, books: [libraryBook({ id: 'guest' }), libraryBook({ id: 'both' })], shelves: [] }))
    const remote = fakeRemote({ version: 2, books: [libraryBook({ id: 'both', status: 'read' })], shelves: [] })
    const view = await renderLibrary(remote)
    expect(view.library().books.map((b) => [b.id, b.status])).toEqual([['both', 'read'], ['guest', 'none']])
    expect(view.library().syncStatus).toBe('synced')
    expect(remote.applied).toHaveLength(1)
    expect(remote.applied[0].upsertBooks.map((b) => b.id)).toEqual(['guest'])
    expect(localStorage.getItem(GUEST_KEY)).toBeNull()
    await view.unmount()
  })

  it('writes each change as a diff', async () => {
    const remote = fakeRemote({ version: 2, books: [libraryBook({ id: 'a' }), libraryBook({ id: 'b' })], shelves: [] })
    const view = await renderLibrary(remote)
    await act(async () => view.library().setStatus('a', 'reading'))
    await act(async () => view.library().removeBook('b'))
    expect(remote.applied.map((c) => [c.upsertBooks.map((b) => `${b.id}:${b.status}`), c.deleteBooks])).toEqual([
      [['a:reading'], []],
      [[], ['b']],
    ])
    await view.unmount()
  })

  it('keeps edits made while the server copy loads', async () => {
    let resolve!: (state: LibraryState) => void
    const remote = fakeRemote({ version: 2, books: [], shelves: [] })
    remote.library.load = vi.fn(() => new Promise<LibraryState>((r) => { resolve = r }))
    const view = await renderLibrary(remote)
    await act(async () => void view.library().addBook(libraryBook({ id: 'new' })))
    await act(async () => resolve({ version: 2, books: [libraryBook({ id: 'server' })], shelves: [] }))
    expect(view.library().books.map((b) => b.id)).toEqual(['server', 'new'])
    expect(remote.applied.at(-1)?.upsertBooks.map((b) => b.id)).toEqual(['new'])
    await view.unmount()
  })

  it('does not bring back books removed after a failed save', async () => {
    const remote = fakeRemote({ version: 2, books: [libraryBook({ id: 'a' }), libraryBook({ id: 'b' })], shelves: [] })
    let fail = true
    remote.library.apply = vi.fn(async (changes: LibraryChanges) => {
      if (fail) throw new Error('offline')
      remote.applied.push(changes)
    })
    const view = await renderLibrary(remote)
    await act(async () => view.library().setStatus('a', 'read'))
    expect(view.library().syncStatus).toBe('error')
    await act(async () => view.library().removeBook('b'))
    fail = false
    await act(async () => view.library().retrySync())
    expect(view.library().books.map((b) => [b.id, b.status])).toEqual([['a', 'read']])
    expect(view.library().syncStatus).toBe('synced')
    expect(remote.applied.at(-1)).toMatchObject({ deleteBooks: ['b'] })
    await view.unmount()
  })

  it('sends edits from an earlier offline session, but keeps removals from other devices', async () => {
    const synced: LibraryState = { version: 2, books: [libraryBook({ id: 'a' }), libraryBook({ id: 'gone' })], shelves: [] }
    localStorage.setItem(`${accountKey('user-1')}/synced`, JSON.stringify(synced))
    localStorage.setItem(accountKey('user-1'), JSON.stringify({ ...synced, books: [...synced.books, libraryBook({ id: 'offline' })] }))
    // Another device removed 'gone' in the meantime.
    const remote = fakeRemote({ version: 2, books: [libraryBook({ id: 'a' })], shelves: [] })
    const view = await renderLibrary(remote)
    expect(view.library().books.map((b) => b.id)).toEqual(['a', 'offline'])
    expect(remote.applied.at(-1)?.upsertBooks.map((b) => b.id)).toEqual(['offline'])
    await view.unmount()
  })

  it('keeps working on the device alone without an account', async () => {
    const view = await renderLibrary(null)
    expect(view.library().syncStatus).toBe('local')
    await act(async () => void view.library().addBook(libraryBook({ id: 'x' })))
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!).books).toHaveLength(1)
    await view.unmount()
  })
})

describe('ratings and imports', () => {
  it('sets and takes away a rating', async () => {
    const view = await renderLibrary(null)
    await act(async () => void view.library().addBook(libraryBook({ id: 'x' })))
    await act(async () => view.library().setRating('x', 4))
    expect(view.library().books[0].rating).toBe(4)
    await act(async () => view.library().setRating('x', null))
    expect('rating' in view.library().books[0]).toBe(false)
    await view.unmount()
  })

  it('imports books onto genre shelves and only fills in gaps of books already there', async () => {
    const view = await renderLibrary(null)
    await act(async () => void view.library().addBook(libraryBook({ id: 'old' })))
    await act(async () => view.library().setStatus('old', 'reading'))
    await act(async () => view.library().importBooks([
      { book: libraryBook({ id: 'old' }), existingId: 'old', status: 'read', rating: 5 },
      { book: libraryBook({ id: 'f1', subjects: ['Fantasy fiction'] }), status: 'read', rating: 3, readAt: '2024-03-17', addedAt: '2023-12-01T12:00:00.000Z' },
      { book: libraryBook({ id: 'f2', subjects: ['Fantasy'] }), status: 'wantToRead' },
      { book: libraryBook({ id: 'plain' }), status: 'none' },
    ]))
    const { books, shelves } = view.library()
    const byId = (id: string) => books.find((b) => b.id === id)!
    // The reader's own status stays; the missing rating is filled in.
    expect(byId('old')).toMatchObject({ status: 'reading', rating: 5 })
    expect(byId('f1')).toMatchObject({ status: 'read', rating: 3, readAt: '2024-03-17', addedAt: '2023-12-01T12:00:00.000Z' })
    expect(shelves.filter((s) => s.category === 'fantasy')).toHaveLength(1)
    expect(byId('f1').shelfId).toBe(byId('f2').shelfId)
    expect(byId('plain').shelfId).toBeNull()
    await view.unmount()
  })
})
