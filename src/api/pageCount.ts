import type { Book } from '../types'
import { dnbPageCount } from './dnb'
import { openLibraryPageCount } from './openLibrary'
import { normalize, searchBooks } from './search'

const surname = (book: Book) => normalize(book.authors[0] ?? '').split(' ').pop()

/**
 * The page count of a book that was saved without one: from its own record, then from its ISBN, then from
 * another edition with the same title and author. Undefined when no catalogue knows it; throws when none
 * was found but a catalogue could not be asked.
 */
export async function findPageCount(book: Book, signal?: AbortSignal): Promise<number | undefined> {
  let failure: unknown
  const ask = async (lookup: () => Promise<number | undefined>) => {
    try {
      return await lookup()
    } catch (error) {
      if (signal?.aborted) throw error
      failure = error
      return undefined
    }
  }
  const { id, isbn, title } = book
  const pages =
    (id.startsWith('dnb:') ? await ask(() => dnbPageCount({ idn: id.slice(4) }, signal)) : undefined) ??
    (id.startsWith('/works/') ? await ask(() => openLibraryPageCount(id, signal)) : undefined) ??
    (isbn ? await ask(() => dnbPageCount({ isbn }, signal)) : undefined) ??
    (surname(book) ? await ask(async () => {
      const found = await searchBooks({ text: `${title} ${surname(book)}`, field: 'all', freeOnly: false, language: 'any', limit: 10 }, signal)
      // The whole title has to match: volumes of a series often differ only in the subtitle.
      return found.find((b) => b.pages && normalize(b.title) === normalize(title) && surname(b) === surname(book))?.pages
    }) : undefined)
  if (!pages && failure) throw failure
  return pages
}
