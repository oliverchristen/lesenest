import type { Book } from '../types'
import { fields, toEdition } from './marc'
import { STUDY_GUIDE, normalize } from './search'

const BASE = 'https://services.dnb.de/sru/dnb'
const BLURB = /^https:\/\/services\.dnb\.de\/plus\/idn\/[\dX]+\/blurb\/?$/

const withoutSubtitle = (title: string) => normalize(title.replace(/\s*[:(].*$/, ''))

/**
 * The page of the German National Library with the publisher's German blurb of a book. The app only links to it:
 * the texts belong to the publishers. Old editions often have a link but no text behind it, so the newest
 * edition with the same title counts.
 */
export async function findGermanBlurb(book: Book, signal?: AbortSignal): Promise<string | null> {
  const title = withoutSubtitle(book.title)
  const surname = normalize(book.authors[0] ?? '').split(' ').pop()
  if (!title || !surname) return null
  const query = [...title.split(' ').map((w) => `tit="${w}"`), `per="${surname}"`, 'spr=ger'].join(' and ')
  const url = `${BASE}?${new URLSearchParams({ version: '1.1', operation: 'searchRetrieve', query: `${query} sortBy jhr/sort.descending`, recordSchema: 'MARC21-xml', maximumRecords: '50' })}`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`DNB blurb lookup failed: ${response.status}`)
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
  const thisYear = new Date().getFullYear()
  const found: { link: string; year: number }[] = []
  for (const record of Array.from(xml.getElementsByTagNameNS('*', 'record'))) {
    if (record.getAttribute('type') !== 'Bibliographic') continue
    const link = fields(record, '856', 'u').find((u) => BLURB.test(u))
    const edition = link ? toEdition(record) : null
    if (!link || !edition || withoutSubtitle(edition.title) !== title) continue
    if (STUDY_GUIDE.test([edition.title, ...fields(record, '245', 'b')].join(' '))) continue
    found.push({ link, year: edition.year ?? 0 })
  }
  // Announced editions may not have their text yet: they come after the published ones.
  const rank = (year: number) => (year > thisYear ? -1 : year)
  return found.sort((a, b) => rank(b.year) - rank(a.year))[0]?.link ?? null
}
