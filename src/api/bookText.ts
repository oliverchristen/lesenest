import { textKey, textRequest } from '../../supabase/functions/_shared/bookText'
import { loadBackend } from '../backend'
import { toLatin } from '../library/script'
import { isInBookLanguage } from '../library/textLanguage'
import type { Book } from '../types'

/** Texts found in this visit. Books without one are asked for again, for example after signing in. */
const texts = new Map<string, string>()
/** Requests under way, so a book opened twice in a row is not written (and paid for) twice. */
const pending = new Map<string, Promise<string | null>>()

/** Keys already looked up ahead of time in this visit. */
const lookedUp = new Set<string>()
/** Texts looked up with one request; their keys travel in the address, which must not get too long. */
const LOOKUP_BATCH = 40

const requestFor = (book: Book) => textRequest({ title: book.title, author: book.authors[0] ?? '', language: book.language })

/** Remembers a text that is fit to be shown, and returns it. */
function keep(key: string, text: string | null, language: string): string | null {
  if (!text || !isInBookLanguage(text, language)) return null
  const latin = toLatin(text)
  texts.set(key, latin)
  return latin
}

/** The text if it has already arrived. */
export function knownBookText(book: Book): string | undefined {
  const request = requestFor(book)
  return request ? texts.get(textKey(request)) : undefined
}

/** Fetches the texts already written for some books, with one request. Never has a new one written: that costs money. */
export async function preloadBookTexts(books: Book[]): Promise<void> {
  const languages = new Map<string, string>()
  for (const book of books) {
    const request = requestFor(book)
    if (request && !texts.has(textKey(request)) && !lookedUp.has(textKey(request))) languages.set(textKey(request), request.language)
  }
  const backend = languages.size ? await loadBackend() : null
  if (!backend) return
  const keys = [...languages.keys()]
  for (const key of keys) lookedUp.add(key)
  for (let i = 0; i < keys.length; i += LOOKUP_BATCH) {
    for (const [key, text] of await backend.storedBookTexts(keys.slice(i, i + LOOKUP_BATCH))) keep(key, text, languages.get(key)!)
  }
}

/**
 * A short text about the book written by an AI, in the book's language, or null. Texts written before are there
 * for everyone; a new one is only written for signed-in readers, within a daily limit, and only for books the AI knows.
 */
export async function loadBookText(book: Book): Promise<string | null> {
  const request = requestFor(book)
  const backend = request && (await loadBackend())
  if (!backend) return null
  const key = textKey(request)
  const known = texts.get(key)
  if (known) return known
  let asked = pending.get(key)
  if (!asked) {
    asked = backend.bookText(request).finally(() => pending.delete(key))
    pending.set(key, asked)
  }
  return keep(key, await asked, request.language)
}
