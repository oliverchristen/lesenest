import { FunctionsHttpError, createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Book, LibraryBook, ReadingStatus, Shelf } from '../types'
import type { LibraryChanges, LibraryState, RemoteLibrary } from '../storage/types'
import { CoverError, type Account, type Backend, type CoverResult } from './types'

// The only file that knows about Supabase. Table layout: supabase/migrations/.

interface BookRow {
  id: string
  book: Book
  shelf_id: string | null
  status: ReadingStatus
  pinned: boolean
  added_at: string
}

interface ShelfRow {
  id: string
  category: string
  custom_label: string | null
  auto: boolean
}

export function toBookRow({ shelfId, status, pinned, addedAt, ...book }: LibraryBook): BookRow {
  return { id: book.id, book, shelf_id: shelfId, status, pinned, added_at: addedAt }
}

export function fromBookRow(row: BookRow): LibraryBook {
  return { ...row.book, id: row.id, shelfId: row.shelf_id, status: row.status, pinned: row.pinned, addedAt: row.added_at }
}

export function toShelfRow(shelf: Shelf): ShelfRow {
  return { id: shelf.id, category: shelf.category, custom_label: shelf.customLabel ?? null, auto: shelf.auto ?? false }
}

export function fromShelfRow(row: ShelfRow): Shelf {
  const shelf: Shelf = { id: row.id, category: row.category }
  if (row.custom_label !== null) shelf.customLabel = row.custom_label
  if (row.auto) shelf.auto = true
  return shelf
}

const toAccount = (user: User | null | undefined): Account | null => (user ? { id: user.id, email: user.email } : null)

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data
}

class SupabaseLibrary implements RemoteLibrary {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async load(): Promise<LibraryState> {
    const [books, shelves] = await Promise.all([
      this.client.from('library_books').select('id, book, shelf_id, status, pinned, added_at').order('added_at'),
      this.client.from('shelves').select('id, category, custom_label, auto').order('created_at'),
    ])
    return {
      version: 2,
      books: (check(books) as BookRow[]).map(fromBookRow),
      shelves: (check(shelves) as ShelfRow[]).map(fromShelfRow),
    }
  }

  async apply(changes: LibraryChanges): Promise<void> {
    const writes: PromiseLike<unknown>[] = []
    if (changes.upsertShelves.length) writes.push(this.client.from('shelves').upsert(changes.upsertShelves.map(toShelfRow)).then(check))
    if (changes.upsertBooks.length) writes.push(this.client.from('library_books').upsert(changes.upsertBooks.map(toBookRow)).then(check))
    if (changes.deleteBooks.length) writes.push(this.client.from('library_books').delete().in('id', changes.deleteBooks).then(check))
    if (changes.deleteShelves.length) writes.push(this.client.from('shelves').delete().in('id', changes.deleteShelves).then(check))
    await Promise.all(writes)
  }
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const client = createClient(url, key, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } })
  return {
    async currentAccount() {
      const { data } = await client.auth.getSession()
      return toAccount(data.session?.user)
    },
    onAccountChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(toAccount(session?.user)))
      return () => data.subscription.unsubscribe()
    },
    async sendSignInLink(email, language) {
      const redirect = window.location.origin + window.location.pathname
      // `data` becomes the new account's metadata; the email templates pick their language from `locale`.
      const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, data: { locale: language } } })
      if (error) throw new Error(error.message)
    },
    async setLanguage(language) {
      const { data } = await client.auth.getSession()
      if (!data.session || data.session.user.user_metadata?.locale === language) return
      const { error } = await client.auth.updateUser({ data: { locale: language } })
      if (error) throw new Error(error.message)
    },
    async signOut() {
      await client.auth.signOut()
    },
    async deleteAccount() {
      const { error } = await client.rpc('delete_own_account')
      if (error) throw new Error(error.message)
      // The session belongs to a user that no longer exists: drop it locally only.
      await client.auth.signOut({ scope: 'local' })
    },
    library: () => new SupabaseLibrary(client),
    async readCover(jpegBase64) {
      const { data, error } = await client.functions.invoke<CoverResult>('read-cover', { body: { image: jpegBase64 } })
      if (error) {
        const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0
        throw new CoverError(status === 401 ? 'signin' : status === 429 ? 'limit' : 'unavailable')
      }
      return data ?? { found: false }
    },
  }
}
