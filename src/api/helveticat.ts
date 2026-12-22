import { groupWorks, toEdition, type CatalogueWork, type Edition } from './marc'
import type { SearchParams } from './openLibrary'

/** Helveticat, the catalogue of the Swiss National Library. */
const BASE = 'https://helveticat.nb.admin.ch/view/sru/41SNL_51_INST'
const MARC = 'http://www.loc.gov/MARC21/slim'
/** The search shows at most 60 books, and every record weighs about 5 KB. */
const MAX_RECORDS = 60

/** Its German subject words for the genre tiles, which search with English Open Library subjects. */
const GENRE_TERMS: Record<string, string[]> = {
  mystery: ['Krimi', 'Kriminalroman'],
  adventure: ['Abenteuer', 'Abenteuerroman'],
  fiction: ['Roman', 'Erzählung'],
  comics: ['Comic'],
  fantasy: ['Fantasy'],
  'science fiction': ['Science-Fiction'],
  'juvenile fiction': ['Kinderbuch', 'Bilderbuch'],
  nonfiction: ['Sachbuch'],
}

function buildQuery(params: SearchParams): string | null {
  const text = params.text.trim()
  const index = { all: 'alma.all_for_ui', title: 'alma.title', author: 'alma.creator', genre: 'alma.subjects', isbn: 'alma.isbn' }[params.field]
  const term = (word: string) => `${index}="${word}"`
  const genres = params.field === 'genre' ? GENRE_TERMS[text.toLowerCase()] : undefined
  const words = text.split(/\s+/).map((w) => w.replace(/["()=<>\\]/g, '')).filter(Boolean)
  if (words.length === 0) return null
  const wanted = genres ? `(${genres.map(term).join(' or ')})` : words.map(term).join(' and ')
  return `${wanted} and alma.language=roh and alma.mms_material_type=BK`
}

/** An article in a journal or a chapter of a book, which the catalogue lists as well (MARC leader, position 7). */
function isPart(record: Element): boolean {
  const level = record.getElementsByTagNameNS(MARC, 'leader')[0]?.textContent?.charAt(7)
  return level === 'a' || level === 'b'
}

/**
 * Searches the Swiss National Library for Romansh books, of which it has far more than the other catalogues.
 * Other languages are not asked for.
 */
export async function searchHelveticat(params: SearchParams, signal?: AbortSignal): Promise<CatalogueWork[]> {
  const query = params.language === 'roh' ? buildQuery(params) : null
  if (!query) return []
  const url = `${BASE}?${new URLSearchParams({ version: '1.2', operation: 'searchRetrieve', query, recordSchema: 'marcxml', maximumRecords: String(MAX_RECORDS) })}`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Helveticat search failed: ${response.status}`)
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
  const editions: Edition[] = []
  for (const record of Array.from(xml.getElementsByTagNameNS(MARC, 'record'))) {
    const edition = isPart(record) ? null : toEdition(record)
    // Many records name their language only in a coded field; the query has made sure of it.
    if (edition) editions.push(edition.languages.includes('roh') ? edition : { ...edition, languages: ['roh'] })
  }
  return groupWorks(editions, 'helveticat', params.language)
}
