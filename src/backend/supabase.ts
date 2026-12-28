import { FunctionsHttpError, createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { textKey } from '../../supabase/functions/_shared/bookText'
import { toPicks } from '../../supabase/functions/_shared/similarBooks'
import type { Book, LibraryBook, ReadingStatus, Shelf } from '../types'
import type { LibraryChanges, LibraryState, RemoteLibrary } from '../storage/types'
import { CoverError, SuggestionError, type Account, type AiSuggestion, type AiSuggestionChoice, type Backend, type Dismissal, type CoverResult, type SeriesNews } from './types'

// The only file that knows about Supabase. Table layout: supabase/migrations/.

interface BookRow {
  id: string
  /** The catalogue data, plus what the reader recorded that needs no column of its own (rating, reading date). */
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

/** The AI suggestion choice as kept in the user metadata (snake case, like `locale`). */
interface AiSuggestionMetadata {
  consented_at?: string | null
  adult_confirmed?: boolean
  declined_at?: string | null
}

export function toAiChoice(metadata: AiSuggestionMetadata | null | undefined): AiSuggestionChoice | undefined {
  if (!metadata) return undefined
  const choice: AiSuggestionChoice = {}
  if (metadata.consented_at && metadata.adult_confirmed) choice.consentedAt = metadata.consented_at
  if (metadata.declined_at) choice.declinedAt = metadata.declined_at
  return choice.consentedAt || choice.declinedAt ? choice : undefined
}

export function aiChoiceMetadata(choice: 'on' | 'off' | 'declined', now = new Date()): AiSuggestionMetadata {
  const at = now.toISOString()
  if (choice === 'on') return { consented_at: at, adult_confirmed: true, declined_at: null }
  // Switching off later also counts as an answer, so the offer does not come back.
  return { consented_at: null, adult_confirmed: false, declined_at: at }
}

const toAccount = (user: User | null | undefined): Account | null => {
  if (!user) return null
  const account: Account = { id: user.id, email: user.email }
  const ai = toAiChoice(user.user_metadata?.ai_suggestions as AiSuggestionMetadata | undefined)
  if (ai) account.aiSuggestions = ai
  const seriesOff = (user.user_metadata?.series_alerts as { in_app_off_at?: string | null } | undefined)?.in_app_off_at
  if (seriesOff) account.seriesHintsOffAt = seriesOff
  return account
}

interface SeriesNewsRow {
  id: string
  series_name: string
  book: Book
  found_at: string
  seen_at: string | null
}

export function fromSeriesNewsRow(row: SeriesNewsRow): SeriesNews {
  return { id: row.id, seriesName: row.series_name, book: { ...row.book, id: row.id }, foundAt: row.found_at, seen: row.seen_at !== null }
}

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
    async verifySignInCode(email, code) {
      // 'email' covers both emails: the first sign-in (confirm sign up) and every later one (magic link).
      const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' })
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
    async ownCover(id) {
      const { data, error } = await client.from('own_covers').select('image').eq('id', id).maybeSingle<{ image: string }>()
      if (error) throw new Error(error.message)
      return data?.image ?? null
    },
    async saveOwnCover(id, image) {
      const { error } = await client.from('own_covers').upsert({ id, image })
      if (error) throw new Error(error.message)
    },
    async deleteOwnCover(id) {
      const { error } = await client.from('own_covers').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    async readCover(jpegBase64) {
      const { data, error } = await client.functions.invoke<CoverResult>('read-cover', { body: { image: jpegBase64 } })
      if (error) {
        const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0
        throw new CoverError(status === 401 ? 'signin' : status === 429 ? 'limit' : 'unavailable')
      }
      return data ?? { found: false }
    },
    async setAiSuggestions(choice) {
      const { error } = await client.auth.updateUser({ data: { ai_suggestions: aiChoiceMetadata(choice) } })
      if (error) throw new Error(error.message)
    },
    async suggestBooks(books, language, exclude = []) {
      const { data, error } = await client.functions.invoke<{ suggestions: AiSuggestion[] }>('suggest-books', { body: { books, language, exclude } })
      if (error) {
        const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0
        throw new SuggestionError(status === 401 ? 'signin' : status === 403 ? 'consent' : status === 429 ? 'limit' : 'unavailable')
      }
      return data?.suggestions ?? []
    },
    async bookText(book) {
      const stored = await client.from('book_texts').select('text').eq('key', textKey(book)).maybeSingle<{ text: string | null }>()
      if (stored.error) throw new Error(stored.error.message)
      if (stored.data) return stored.data.text
      const { data: { session } } = await client.auth.getSession()
      if (!session) return null
      const { data, error } = await client.functions.invoke<{ text: string | null }>('book-text', { body: book })
      if (error) {
        if (error instanceof FunctionsHttpError && (error.context as Response).status === 429) return null
        throw new Error(error.message)
      }
      return data?.text ?? null
    },
    async similarBooks(book) {
      const stored = await client.from('similar_books').select('books').eq('key', textKey(book)).maybeSingle<{ books: unknown }>()
      if (stored.error) throw new Error(stored.error.message)
      if (stored.data) return stored.data.books ? toPicks(stored.data.books) : null
      const { data: { session } } = await client.auth.getSession()
      if (!session) return null
      const { data, error } = await client.functions.invoke<{ books: unknown }>('similar-books', { body: book })
      if (error) {
        if (error instanceof FunctionsHttpError && (error.context as Response).status === 429) return null
        throw new Error(error.message)
      }
      return data?.books ? toPicks(data.books) : null
    },
    async storedBookTexts(keys) {
      const { data, error } = await client.from('book_texts').select('key, text').in('key', keys).not('text', 'is', null)
      if (error) throw new Error(error.message)
      return (data as { key: string; text: string }[]).map((row) => [row.key, row.text])
    },
    async dismissals() {
      const { data, error } = await client.from('dismissed_suggestions').select('key, title, author, dismissed_at').order('dismissed_at')
      if (error) throw new Error(error.message)
      return (data as { key: string; title: string; author: string; dismissed_at: string }[])
        .map((r): Dismissal => ({ key: r.key, title: r.title, author: r.author, dismissedAt: r.dismissed_at }))
    },
    async dismiss({ key, title, author, dismissedAt }) {
      const { error } = await client.from('dismissed_suggestions').upsert({ key, title, author, dismissed_at: dismissedAt })
      if (error) throw new Error(error.message)
    },
    async undismiss(key) {
      const { error } = await client.from('dismissed_suggestions').delete().eq('key', key)
      if (error) throw new Error(error.message)
    },
    async seriesNews() {
      const { data, error } = await client.from('series_news').select('id, series_name, book, found_at, seen_at')
        .is('dismissed_at', null).order('found_at', { ascending: false }).limit(50)
      if (error) throw new Error(error.message)
      return (data as SeriesNewsRow[]).map(fromSeriesNewsRow)
    },
    async markSeriesNews(ids, as) {
      if (!ids.length) return
      const at = new Date().toISOString()
      const { error } = await client.from('series_news').update(as === 'seen' ? { seen_at: at } : { dismissed_at: at, seen_at: at }).in('id', ids)
      if (error) throw new Error(error.message)
    },
    async setSeriesHints(on) {
      const { error } = await client.auth.updateUser({ data: { series_alerts: { in_app_off_at: on ? null : new Date().toISOString() } } })
      if (error) throw new Error(error.message)
    },
    async addPushDevice(device) {
      const { error } = await client.from('push_subscriptions').upsert(device)
      if (error) throw new Error(error.message)
    },
    async removePushDevice(endpoint) {
      const { error } = await client.from('push_subscriptions').delete().eq('endpoint', endpoint)
      if (error) throw new Error(error.message)
    },
  }
}
