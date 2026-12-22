import type { Book } from '../types'
import type { SearchParams } from './openLibrary'

const BASE = 'https://www.gutenberg.org'
const LANG_CODE: Record<string, string> = { ger: 'de', eng: 'en', fre: 'fr', ita: 'it' }
const LANG_NAME: Record<string, string> = { German: 'ger', English: 'eng', French: 'fre', Italian: 'ita' }
const GENRE_TERMS: Record<string, string> = {
  mystery: 'detective', 'juvenile fiction': 'children', comics: 'comic', 'science fiction': 'science fiction',
}

/** Free public-domain books from Project Gutenberg, searched through its OPDS feed. */
export async function searchGutenberg(params: SearchParams, signal?: AbortSignal): Promise<Book[]> {
  const text = params.text.trim().replace(/["]/g, '')
  // Gutenberg books have no ISBN, and none of them are in Romansh.
  if (!text || params.field === 'isbn' || params.language === 'roh') return []
  const prefix = { all: '', title: 't.', author: 'a.', genre: 's.', isbn: '' }[params.field]
  const term = params.field === 'genre' ? (GENRE_TERMS[text.toLowerCase()] ?? text) : text
  const words = term.split(/\s+/).map((w) => prefix + w)
  if (params.language !== 'any') words.push(`l.${LANG_CODE[params.language]}`)
  const response = await fetch(`${BASE}/ebooks/search.opds/?query=${encodeURIComponent(words.join(' '))}`, { signal })
  if (!response.ok) throw new Error(`Gutenberg search failed: ${response.status}`)
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
  const books: Book[] = []
  for (const entry of Array.from(xml.getElementsByTagName('entry'))) {
    const id = entry.getElementsByTagName('id')[0]?.textContent?.match(/ebooks\/(\d+)\.opds$/)?.[1]
    const rawTitle = entry.getElementsByTagName('title')[0]?.textContent
    if (!id || !rawTitle) continue
    const lang = rawTitle.match(/\((\w+)\)\s*$/)?.[1]
    const language = lang ? LANG_NAME[lang] : undefined
    const author = entry.getElementsByTagName('content')[0]?.textContent?.trim()
    books.push({
      id: `gutenberg:${id}`,
      title: rawTitle.replace(/\s*\(\w+\)\s*$/, '').trim(),
      authors: author && author !== 'Various' && author !== 'Anonymous' ? [author] : [],
      subjects: params.field === 'genre' ? [term] : [],
      language,
      languages: language ? [language] : [],
      freeToRead: true,
      coverImage: `${BASE}/cache/epub/${id}/pg${id}.cover.medium.jpg`,
      readLink: `${BASE}/ebooks/${id}.html.images`,
      source: 'gutenberg',
    })
  }
  return books
}
