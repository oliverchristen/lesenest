// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GUEST_KEY } from '../storage/localStore'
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

  it('keeps working on the device alone without an account', async () => {
    const view = await renderLibrary(null)
    expect(view.library().syncStatus).toBe('local')
    await act(async () => void view.library().addBook(libraryBook({ id: 'x' })))
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!).books).toHaveLength(1)
    await view.unmount()
  })
})
