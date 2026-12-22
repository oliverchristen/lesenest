import { matchesLanguage, type SearchParams } from './openLibrary'
import { fields, groupWorks, pageCount, toEdition, type CatalogueWork, type Edition } from './marc'

const BASE = 'https://services.dnb.de/sru/dnb'

/** The DNB indexes German subject words; the genre tiles search with English Open Library subjects. */
const GENRE_TERMS: Record<string, string> = {
  mystery: 'Kriminalroman',
  adventure: 'Abenteuerroman',
  fiction: 'Roman',
  comics: 'Comic',
  fantasy: 'Fantasy',
  'science fiction': 'Science-Fiction',
  'juvenile fiction': 'Kinderbuch',
  nonfiction: 'Sachbuch',
}

function buildQuery(params: SearchParams): string | null {
  const text = params.text.trim()
  if (!text) return null
  const index = { all: 'woe', title: 'tit', author: 'per', genre: 'sw', isbn: 'num' }[params.field]
  const terms = params.field === 'genre'
    ? [GENRE_TERMS[text.toLowerCase()] ?? text]
    : text.split(/\s+/).map((w) => w.replace(/["()=<>]/g, '')).filter(Boolean)
  if (terms.length === 0) return null
  const parts = terms.map((w) => `${index}="${w}"`)
  parts.push('mat=books')
  if (params.language !== 'any' && params.field !== 'isbn') parts.push(`spr=${params.language}`)
  return parts.join(' and ')
}

/** The page count of one record or edition, by its DNB number or ISBN. */
export async function dnbPageCount(by: { idn: string } | { isbn: string }, signal?: AbortSignal): Promise<number | undefined> {
  const query = 'idn' in by ? `idn=${by.idn}` : `num="${by.isbn}" and mat=books`
  const url = `${BASE}?${new URLSearchParams({ version: '1.1', operation: 'searchRetrieve', query, recordSchema: 'MARC21-xml', maximumRecords: '10' })}`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`DNB lookup failed: ${response.status}`)
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
  return fields(xml.documentElement, '300', 'a').map(pageCount).find(Boolean)
}

/** Searches the German National Library and groups the editions of each work. */
export async function searchDnb(params: SearchParams, signal?: AbortSignal): Promise<CatalogueWork[]> {
  const query = buildQuery(params)
  if (!query) return []
  const url = `${BASE}?${new URLSearchParams({ version: '1.1', operation: 'searchRetrieve', query, recordSchema: 'MARC21-xml', maximumRecords: '100' })}`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`DNB search failed: ${response.status}`)
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
  const filter = params.field === 'isbn' ? 'any' : params.language
  const seen = new Set<string>()
  const editions: Edition[] = []
  for (const record of Array.from(xml.getElementsByTagNameNS('*', 'record'))) {
    if (record.getAttribute('type') !== 'Bibliographic') continue
    const edition = toEdition(record)
    if (!edition || seen.has(edition.id)) continue
    // Bilingual or foreign editions slip through the language index.
    if (!matchesLanguage(edition.languages, filter)) continue
    seen.add(edition.id)
    editions.push(edition)
  }
  return groupWorks(editions, 'dnb', filter)
}
