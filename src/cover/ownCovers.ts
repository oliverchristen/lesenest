import { useEffect, useSyncExternalStore } from 'react'

/**
 * The reader's own photos of covers. A book names its photo by a random id (`LibraryBook.ownCover`); a photo never
 * changes, a new one gets a new id. The photos live in IndexedDB, because localStorage, where the library is, holds
 * only about 5 MB. With an account they are also kept on the server and fetched from there on other devices.
 */

/** The account's photos on the server. */
export interface RemoteCovers {
  accountId: string
  load(id: string): Promise<string | null>
  save(id: string, image: string): Promise<void>
  remove(id: string): Promise<void>
}

interface StoredCover {
  id: string
  /** The photo as a data: URL. */
  image: string
  /** The account whose server copy has the photo; missing until it is uploaded. */
  accountId?: string
}

let database: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('lesenest', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('covers', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error: unknown) => {
    database = null
    throw error
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('covers', mode)
    const request = action(transaction.objectStore('covers'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

const readStored = (id: string) => run<StoredCover | undefined>('readonly', (store) => store.get(id)).catch(() => undefined)
const writeStored = (cover: StoredCover) => run('readwrite', (store) => store.put(cover))

/** Photos looked up in this visit; null when a photo was found neither here nor on the server. */
const known = new Map<string, string | null>()
const loading = new Set<string>()
const uploads = new Map<string, Promise<void>>()
/** Photos that need no upload to the current account. */
const settled = new Set<string>()
const listeners = new Set<() => void>()
let remote: RemoteCovers | null = null

function set(id: string, image: string | null) {
  known.set(id, image)
  listeners.forEach((listener) => listener())
}

/** Looks again for photos that were not found, e.g. once the device is online. */
export function retryMissingCovers(): void {
  for (const [id, image] of known) if (image === null) known.delete(id)
  listeners.forEach((listener) => listener())
}

export function setRemoteCovers(next: RemoteCovers | null): void {
  remote = next
  settled.clear()
  retryMissingCovers()
}

export async function loadOwnCover(id: string): Promise<void> {
  if (known.has(id) || loading.has(id)) return
  loading.add(id)
  let image: string | null = null
  try {
    image = (await readStored(id))?.image ?? null
    // The account may arrive while the photo is being looked up: then ask it, too.
    for (let asked: RemoteCovers | null = null; !image && remote && remote !== asked;) {
      asked = remote
      image = await asked.load(id).catch(() => null)
      if (image) await writeStored({ id, image, accountId: asked.accountId }).catch(() => {})
    }
  } finally {
    loading.delete(id)
    set(id, image)
  }
}

/** Keeps a new photo on this device and returns its id. Fails when the browser cannot store it. */
export async function saveOwnCover(image: string): Promise<string> {
  // Not crypto.randomUUID, which older iPads lack.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
  await writeStored({ id, image })
  set(id, image)
  return id
}

/** Uploads the photos among `ids` that the account does not have yet. A failed one is sent with the next call. */
export async function uploadOwnCovers(ids: string[]): Promise<void> {
  const target = remote
  if (!target) return
  for (const id of ids) {
    if (remote !== target) return
    if (settled.has(id) || uploads.has(id)) continue
    const stored = await readStored(id)
    if (!stored || stored.accountId === target.accountId) {
      if (remote === target) settled.add(id)
      continue
    }
    const upload = target.save(id, stored.image).then(async () => {
      if (remote === target) settled.add(id)
      await writeStored({ ...stored, accountId: target.accountId })
    }).catch(() => {})
    uploads.set(id, upload)
    await upload
    uploads.delete(id)
  }
}

/** Deletes a photo no book shows any more, from this device and from the account. */
export async function deleteOwnCover(id: string): Promise<void> {
  // An upload still under way would bring it back.
  await uploads.get(id)
  await Promise.allSettled([run('readwrite', (store) => store.delete(id)), remote?.remove(id)])
  known.delete(id)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The photo with this id: undefined while it is looked up, null when there is none. */
export function useOwnCover(id: string | undefined): string | null | undefined {
  const image = useSyncExternalStore(
    subscribe,
    () => (id ? known.get(id) : null),
  )
  useEffect(() => {
    if (id && image === undefined) void loadOwnCover(id)
  }, [id, image])
  return image
}
