import { useEffect, useRef } from 'react'
import type { Backend } from '../backend'
import type { Library } from '../library/useLibrary'
import { deleteOwnCover, retryMissingCovers, setRemoteCovers, uploadOwnCovers } from './ownCovers'

/** Keeps the reader's cover photos in step with the library: uploads new ones, deletes those no book shows any more. */
export function useOwnCoverSync(library: Pick<Library, 'books' | 'key' | 'syncStatus'>, backend: Backend | null, accountId: string | undefined) {
  useEffect(() => {
    if (!backend || !accountId) return
    setRemoteCovers({
      accountId,
      load: (id) => backend.ownCover(id),
      save: (id, image) => backend.saveOwnCover(id, image),
      remove: (id) => backend.deleteOwnCover(id),
    })
    return () => setRemoteCovers(null)
  }, [backend, accountId])

  const used = library.books.flatMap((b) => b.ownCover ?? []).join(' ')
  const synced = library.syncStatus === 'synced'
  useEffect(() => {
    if (!backend || !accountId || !synced) return
    const upload = () => void uploadOwnCovers(used.split(' ').filter(Boolean))
    upload()
    window.addEventListener('online', upload)
    return () => window.removeEventListener('online', upload)
  }, [backend, accountId, synced, used])

  useEffect(() => {
    window.addEventListener('online', retryMissingCovers)
    return () => window.removeEventListener('online', retryMissingCovers)
  }, [])

  const before = useRef({ key: library.key, used })
  useEffect(() => {
    const last = before.current
    before.current = { key: library.key, used }
    // Another library (signed in or out): its photos are not unused, only out of sight.
    if (last.key !== library.key) return
    const still = new Set(used.split(' '))
    for (const id of last.used.split(' ')) if (id && !still.has(id)) void deleteOwnCover(id)
  }, [library.key, used])
}
