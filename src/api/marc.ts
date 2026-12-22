import type { Book } from '../types'
import { isReadingSeries, parseVolume, type Series } from '../../supabase/functions/_shared/series'
import type { LanguageFilter } from './openLibrary'

/** Study guides, theatre programmes and theses clutter the results without being books to read. */
const SKIPPED_GENRES = ['lehr- und lernressource', 'programmheft', 'hochschulschrift', 'aufsatzsammlung']

export interface Edition {
  id: string
  title: string
  author?: string
  isbn?: string
  /** Languages of the text, main one first. */
  languages: string[]
  year?: number
  pages?: number
  subjects: string[]
  series?: Series
}

function clean(text: string): string {
  // Accents as single characters, without MARC non-sorting markers and trailing ISBD punctuation.
  return text.normalize('NFC').replace(/[\u0098\u009c¬]|<<|>>/g, '').replace(/\s*[/:;,.=]\s*$/, '').trim()
}

function invertName(name: string): string {
  const [last, first] = name.split(',').map((s) => s.trim())
  return first ? `${first} ${last}` : last
}

/** The values of a subfield, over all fields with that tag. */
export function fields(record: Element, tag: string, code: string): string[] {
  const out: string[] = []
  for (const field of Array.from(record.getElementsByTagNameNS('*', 'datafield'))) {
    if (field.getAttribute('tag') !== tag) continue
    for (const sub of Array.from(field.getElementsByTagNameNS('*', 'subfield'))) {
      if (sub.getAttribute('code') === code && sub.textContent) out.push(sub.textContent)
    }
  }
  return out
}

/** The reading series a record names (MARC 830, 490 or 800), leaving out publisher series. */
function seriesOf(record: Element): Series | undefined {
  const statements: Series[] = []
  for (const field of Array.from(record.getElementsByTagNameNS('*', 'datafield'))) {
    const tag = field.getAttribute('tag')
    if (tag !== '830' && tag !== '490' && tag !== '800') continue
    const sub = (code: string) => Array.from(field.getElementsByTagNameNS('*', 'subfield')).find((s) => s.getAttribute('code') === code)?.textContent ?? undefined
    const name = sub(tag === '800' ? 't' : 'a')
    if (name) statements.push({ name: clean(name), volume: parseVolume(sub('v')) })
  }
  return statements.find(isReadingSeries)
}

function controlNumber(record: Element): string | undefined {
  for (const field of Array.from(record.getElementsByTagNameNS('*', 'controlfield'))) {
    if (field.getAttribute('tag') === '001') return field.textContent ?? undefined
  }
  return undefined
}

/**
 * Pages from a record's extent: "186 Seiten" in newer records, "186 S." or "186 p." in older ones. Of several counts, as in
 * "156, [16] S.", the largest is the main one; the others are unnumbered pages, plates or advertisements.
 */
export function pageCount(extent: string): number | undefined {
  const counted = extent.match(/^.*\d.*?(?:Seiten|S\b|pages|[ps]\.)/)?.[0]
  return counted ? Math.max(...counted.match(/\d+/g)!.map(Number)) || undefined : undefined
}

/** Reads a record; null for what is not a book to read, such as audiobooks and theses. */
export function toEdition(record: Element): Edition | null {
  const id = controlNumber(record)
  const title = fields(record, '245', 'a')[0]
  if (!id || !title) return null
  // The content type comes as a word ($a), a code ($b) or both.
  const contentTypes = [...fields(record, '336', 'a'), ...fields(record, '336', 'b')]
  if (contentTypes.length && !contentTypes.some((c) => c.includes('Text') || c === 'txt')) return null
  const genres = fields(record, '655', 'a')
  if (genres.some((g) => SKIPPED_GENRES.includes(g.toLowerCase()))) return null
  const isbn = fields(record, '020', 'a').map((i) => i.replace(/-/g, '').match(/\d{13}|\d{9}[\dX]/)?.[0]).find(Boolean)
  const year = fields(record, '264', 'c').concat(fields(record, '260', 'c')).map((c) => c.match(/\d{4}/)?.[0]).find(Boolean)
  const pages = fields(record, '300', 'a').map(pageCount).find(Boolean)
  const author = fields(record, '100', 'a')[0] ?? fields(record, '700', 'a')[0]
  return {
    id,
    title: clean(title),
    author: author ? invertName(clean(author)) : undefined,
    isbn: isbn ?? undefined,
    languages: fields(record, '041', 'a'),
    year: year ? Number(year) : undefined,
    pages,
    subjects: [...genres, ...fields(record, '650', 'a')].map(clean),
    series: seriesOf(record),
  }
}

export function workKey(title: string, author?: string): string {
  const t = title.toLowerCase().replace(/\s*[:(].*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const surname = (author ?? '').toLowerCase().split(/\s+/).pop() ?? ''
  return `${t}|${surname}`
}

export interface CatalogueWork {
  book: Book
  /** Number of editions found: a rough measure of how well known a work is. */
  editions: number
}

/** Groups the editions of each work into one book, for a library catalogue with MARC records. */
export function groupWorks(found: Edition[], catalogue: 'dnb' | 'helveticat', filter: LanguageFilter): CatalogueWork[] {
  const groups = new Map<string, Edition[]>()
  for (const edition of found) {
    const key = workKey(edition.title, edition.author)
    groups.set(key, [...(groups.get(key) ?? []), edition])
  }
  return [...groups.values()].map((editions) => {
    // Show the newest edition that has an ISBN, so cover and shop links work.
    const best = [...editions].sort((a, b) => Number(Boolean(b.isbn)) - Number(Boolean(a.isbn)) || (b.year ?? 0) - (a.year ?? 0))[0]
    const series = best.series ?? editions.find((e) => e.series)?.series
    const languages = [...new Set(editions.flatMap((e) => (filter === 'roh' ? e.languages : e.languages.slice(0, 1))))]
    return {
      editions: editions.length,
      book: {
        id: `${catalogue}:${best.id}`,
        title: best.title,
        authors: best.author ? [best.author] : [],
        year: Math.min(...editions.map((e) => e.year ?? 9999)) === 9999 ? undefined : Math.min(...editions.map((e) => e.year ?? 9999)),
        isbn: best.isbn,
        subjects: [...new Set(editions.flatMap((e) => e.subjects))].slice(0, 40),
        language: filter === 'roh' && best.languages.includes('roh') ? 'roh' : best.languages[0],
        languages,
        pages: best.pages ?? editions.find((e) => e.pages)?.pages,
        freeToRead: false,
        coverImage: best.isbn ? `https://covers.openlibrary.org/b/isbn/${best.isbn}-M.jpg` : undefined,
        source: catalogue,
        ...(series ? { series } : {}),
      },
    }
  })
}
