import { textKey, textRequest } from '../../supabase/functions/_shared/bookText'
import { loadBackend } from '../backend'
import { toLatin } from '../library/script'
import { isInBookLanguage } from '../library/textLanguage'
import type { Book } from '../types'

/** Texts found in this visit. Books without one are asked for again, for example after signing in. */
const texts = new Map<string, string>()
/** Requests under way, so a book opened twice in a row is not written (and paid for) twice. */
const pending = new Map<string, Promise<string | null>>()

/**
 * A short text about the book written by an AI, in the book's language, or null. Texts written before are there
 * for everyone; a new one is only written for signed-in readers, within a daily limit, and only for books the AI knows.
 */
export async function loadBookText(book: Book): Promise<string | null> {
  const request = textRequest({ title: book.title, author: book.authors[0] ?? '', language: book.language })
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
  const text = await asked
  if (!text || !isInBookLanguage(text, book.language)) return null
  const latin = toLatin(text)
  texts.set(key, latin)
  return latin
}
