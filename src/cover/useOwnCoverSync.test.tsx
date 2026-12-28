// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Backend } from '../backend'
import type { Library } from '../library/useLibrary'
import { libraryBook } from '../test/factories'
import { deleteOwnCover, uploadOwnCovers } from './ownCovers'
import { useOwnCoverSync } from './useOwnCoverSync'

vi.mock('./ownCovers', () => ({ deleteOwnCover: vi.fn(async () => {}), uploadOwnCovers: vi.fn(async () => {}), retryMissingCovers: vi.fn(), setRemoteCovers: vi.fn() }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Part = Pick<Library, 'books' | 'key' | 'syncStatus'>
const backend = {} as Backend
const withPhoto = libraryBook({ id: 'a', ownCover: 'photo-1' })

async function start(first: Part, account?: string) {
  function Probe({ library, accountId }: { library: Part; accountId?: string }) {
    useOwnCoverSync(library, backend, accountId)
    return null
  }
  const root = createRoot(document.createElement('div'))
  const show = (library: Part, accountId?: string) => act(async () => root.render(<Probe library={library} accountId={accountId} />))
  await show(first, account)
  return show
}

describe('useOwnCoverSync', () => {
  beforeEach(() => vi.clearAllMocks())

  it('deletes a photo once its book is removed or shows another one', async () => {
    const show = await start({ books: [withPhoto], key: 'guest', syncStatus: 'local' })
    await show({ books: [{ ...withPhoto, ownCover: 'photo-2' }], key: 'guest', syncStatus: 'local' })
    expect(deleteOwnCover).toHaveBeenLastCalledWith('photo-1')
    await show({ books: [], key: 'guest', syncStatus: 'local' })
    expect(deleteOwnCover).toHaveBeenLastCalledWith('photo-2')
    expect(uploadOwnCovers).not.toHaveBeenCalled()
  })

  it('keeps the photos of a library that is only out of sight, and uploads them once they are in the account', async () => {
    const show = await start({ books: [withPhoto], key: 'guest', syncStatus: 'local' })
    await show({ books: [], key: 'account', syncStatus: 'loading' }, 'user-1')
    await show({ books: [withPhoto], key: 'account', syncStatus: 'loading' }, 'user-1')
    expect(uploadOwnCovers).not.toHaveBeenCalled()
    await show({ books: [withPhoto], key: 'account', syncStatus: 'synced' }, 'user-1')
    expect(uploadOwnCovers).toHaveBeenCalledWith(['photo-1'])
    expect(deleteOwnCover).not.toHaveBeenCalled()
  })
})
