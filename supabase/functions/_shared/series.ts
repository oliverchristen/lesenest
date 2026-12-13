// Series of books: recognising them and finding new volumes. Pure code without imports, shared by the app
// (src/) and the Edge Function check-series (Deno), and unit-tested in src/series/series.test.ts.

/** The series a book belongs to, with its number in the series where known. */
export interface Series {
  name: string
  volume?: number
}

/** A book as far as series matter: what the library holds, or a catalogue record. */
export interface SeriesBook {
  id: string
  title: string
  authors: string[]
  year?: number
  isbn?: string
  language?: string
  series?: Series
}

/**
 * Publisher series («Piper 4511», «Lonely planet», «Weltbild-SammlerEditionen») group unrelated books by one
 * publisher. They are not reading series and would report every new paperback of an author.
 */
const PUBLISHER_SERIES = /taschenb|\btb\b|edition|bibliothek|verlag|\bclub\b|lizenz|sammler|bestseller|hörbuch|audio|lonely planet|piper|\bdtv\b|fischer|rororo|goldmann|heyne|\bbtb\b|ullstein|knaur|diogenes|detebe|suhrkamp|insel|reclam|bastei|blanvalet|kiepenheuer|droemer|aufbau|emons|penguin|vintage|pocket|folio|livre de poche|\bbur\b|oscar mondadori|universal-bibliothek/i

/** Series numbers of reading series stay small; publisher series count into the thousands. */
const MAX_VOLUME = 150

export function isReadingSeries(series: Series): boolean {
  const name = series.name.trim()
  if (name.length < 2 || PUBLISHER_SERIES.test(name)) return false
  return series.volume === undefined || series.volume <= MAX_VOLUME
}

/** «4», «Bd. 4», «4. Fall», «HM436-2» → 4, 4, 4, undefined. */
export function parseVolume(text: string | undefined): number | undefined {
  const match = text?.trim().match(/^(?:(?:Band|Bd\.?|Teil|Folge|Vol\.?|Volume|Book|Tome|Tomo|Libro|Nr\.?|#)\s*)?(\d{1,4})(?:\b|\.)/i)
  return match ? Number(match[1]) : undefined
}

/** A series statement like «Kluftinger-Krimi ; 5» (Open Library, MARC 490 in one string). */
export function parseSeriesStatement(text: string): Series | null {
  const [name, volume] = text.split(/\s*[;,]\s*(?=[^;,]*$)/)
  const cleanName = (volume === undefined ? text : name).replace(/[\s.;:,/]+$/, '').trim()
  const parsedVolume = volume === undefined ? undefined : parseVolume(volume)
  // «Harry Potter, Book 4» splits on the comma; a name that ends in a number word keeps it otherwise.
  if (volume !== undefined && parsedVolume === undefined) return { name: text.replace(/[\s.;:,/]+$/, '').trim() }
  return cleanName ? { name: cleanName, volume: parsedVolume } : null
}

const VOLUME_WORDS = '(?:Band|Bd\\.?|Teil|Folge|Fall|Vol\\.?|Volume|Book|Buch|Tome|Tomo|Libro|#)'

/**
 * The series named in a title, where catalogues do not record it: «Der große Coup (Die Unverbesserlichen 1)»,
 * «Die Unverbesserlichen, Band 2», «Kluftinger 5: Seegrund».
 */
export function seriesFromTitle(title: string): Series | null {
  const inParens = title.match(new RegExp(`\\(([^()]*?\\p{L}[^()]*?)[\\s,;:.-]+${VOLUME_WORDS}?\\s*(\\d{1,3})\\)\\s*$`, 'u'))
  if (inParens) return { name: inParens[1].trim(), volume: Number(inParens[2]) }
  const leading = title.match(/^([^:–-]{2,60}?)\s+(\d{1,3})\s*[:–-]\s+\S/u)
  if (leading && /\p{L}/u.test(leading[1])) return { name: leading[1].trim(), volume: Number(leading[2]) }
  const trailing = title.match(new RegExp(`^(.{2,80}?)[\\s,;:.–-]+${VOLUME_WORDS}\\s*(\\d{1,3})\\s*$`, 'iu'))
  // «Die Unverbesserlichen, Band 2» names the series; «Erntedank. Band 2» is a title and too unsure.
  if (trailing && /,\s*\S+\s*\d+\s*$/u.test(title)) return { name: trailing[1].trim(), volume: Number(trailing[2]) }
  return null
}

/** Loose form of a series name: «Kluftinger-Krimis» and «Kluftinger Krimi» are the same series. */
export function seriesKey(name: string): string {
  const words = name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ')
  const kept = words
    .map((w) => w.replace(/(krimis?|romane?|reihe|serie|series|saga|zyklus|trilogie|trilogy|chronicles?)$/, ''))
    .filter((w) => w && !['der', 'die', 'das', 'the', 'a', 'an', 'le', 'la', 'les', 'il', 'lo', 'i', 'gli', 'ein', 'eine', 'band', 'bd', 'fall', 'teil'].includes(w))
  return kept.join(' ')
}

/** Surname of the first author, which ties volumes of one series together. */
export function authorKey(authors: string[]): string {
  const first = authors[0] ?? ''
  const surname = first.includes(',') ? first.split(',')[0] : first.trim().split(/\s+/).pop() ?? ''
  return surname.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}]+/gu, '')
}

/** Same work in another edition: title without subtitle, plus the author's surname. */
export function workKey(title: string, authors: string[]): string {
  const t = title.toLowerCase().replace(/\s*[:(].*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return `${t}|${authorKey(authors)}`
}

/** The series of a book: as recorded by a catalogue, else as named in its title. */
export function seriesOf(book: SeriesBook): Series | null {
  if (book.series && isReadingSeries(book.series)) return book.series
  const fromTitle = seriesFromTitle(book.title)
  return fromTitle && isReadingSeries(fromTitle) ? fromTitle : null
}

/** A series the reader collects: at least two books of one author in it. */
export interface CollectedSeries {
  key: string
  name: string
  author: string
  /** Surname, for the catalogue query. */
  authorKey: string
  books: SeriesBook[]
  /** Highest number the reader owns, if numbers are known. */
  lastVolume?: number
  /** Year of the newest book the reader owns. */
  lastYear?: number
  languages: string[]
}

export const MIN_BOOKS = 2

/** Groups a library into the series it holds two or more books of. */
export function collectedSeries(books: SeriesBook[], seriesFor: (book: SeriesBook) => Series | null = seriesOf): CollectedSeries[] {
  const groups = new Map<string, { name: string; author: string; books: SeriesBook[]; works: Set<string>; volumes: number[] }>()
  for (const book of books) {
    const series = seriesFor(book)
    const author = authorKey(book.authors)
    if (!series || !author) continue
    const key = `${seriesKey(series.name)}|${author}`
    if (!seriesKey(series.name)) continue
    const group = groups.get(key) ?? { name: series.name, author: book.authors[0], books: [], works: new Set(), volumes: [] }
    group.books.push(book)
    group.works.add(workKey(book.title, book.authors))
    if (series.volume !== undefined) group.volumes.push(series.volume)
    groups.set(key, group)
  }
  return [...groups.entries()]
    .filter(([, g]) => g.works.size >= MIN_BOOKS)
    .map(([key, g]) => {
      const years = g.books.map((b) => b.year).filter((y): y is number => y !== undefined)
      return {
        key,
        name: g.name,
        author: g.author,
        authorKey: key.split('|')[1],
        books: g.books,
        lastVolume: g.volumes.length ? Math.max(...g.volumes) : undefined,
        lastYear: years.length ? Math.max(...years) : undefined,
        languages: [...new Set(g.books.map((b) => b.language).filter((l): l is string => Boolean(l)))],
      }
    })
}

/** How far back a volume still counts as new: older ones the reader has simply not bought yet. */
export const RECENT_YEARS = 1

const isOld = (book: SeriesBook, now: Date) => book.year !== undefined && book.year < now.getFullYear() - RECENT_YEARS

/** Whether any of the editions of a work appeared before the last year: then the work is not new, only reissued. */
export function reissued(volume: SeriesBook, editions: SeriesBook[], now = new Date()): boolean {
  const work = workKey(volume.title, volume.authors)
  return editions.some((e) => workKey(e.title, e.authors) === work && isOld(e, now))
}

/** DNB query for all editions of a work: title words and the author's surname. */
export function dnbWorkQuery(book: SeriesBook): string | null {
  const surname = book.authors[0]?.split(/\s+/).pop()?.replace(/["()=<>]/g, '')
  const words = book.title.replace(/\s*[:(].*$/, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 5)
  return surname && words.length ? [...words.map((w) => `tit="${w}"`), `per="${surname}"`, 'mat=books'].join(' and ') : null
}

/**
 * Volumes of a collected series among catalogue records that are new to the reader: in the same series and
 * by the same author, not owned in any edition, later than the reader's last volume, and published at
 * most a year ago or announced. One edition per work.
 */
export function newVolumes(series: CollectedSeries, candidates: SeriesBook[], owned: SeriesBook[], now = new Date()): SeriesBook[] {
  const ownedWorks = new Set(owned.map((b) => workKey(b.title, b.authors)))
  const ownedIsbns = new Set(owned.map((b) => b.isbn).filter(Boolean))
  const seriesName = series.key.split('|')[0]
  const byWork = new Map<string, SeriesBook>()
  // A new edition of an old volume («Ausgabe zur TV-Serie») is no new volume.
  const old = new Set(candidates.filter((b) => isOld(b, now)).map((b) => workKey(b.title, b.authors)))
  for (const book of candidates) {
    const s = book.series
    if (!s || seriesKey(s.name) !== seriesName || authorKey(book.authors) !== series.authorKey) continue
    if (book.isbn && ownedIsbns.has(book.isbn)) continue
    const work = workKey(book.title, book.authors)
    if (ownedWorks.has(work) || old.has(work)) continue
    if (series.languages.length && book.language && !series.languages.includes(book.language)) continue
    if (book.year === undefined || book.year < now.getFullYear() - RECENT_YEARS) continue
    if (series.lastVolume !== undefined && s.volume !== undefined) {
      if (s.volume <= series.lastVolume) continue
    } else if (series.lastYear !== undefined && book.year < series.lastYear) continue
    const known = byWork.get(work)
    // Prefer the edition with an ISBN, then the earliest (the first edition, not a later paperback).
    if (!known || (!known.isbn && book.isbn) || (Boolean(known.isbn) === Boolean(book.isbn) && (book.year ?? 0) < (known.year ?? 0))) byWork.set(work, book)
  }
  return [...byWork.values()].sort((a, b) => (a.series?.volume ?? 0) - (b.series?.volume ?? 0) || (a.year ?? 0) - (b.year ?? 0))
}

// ---- DNB catalogue records (MARC21-xml), read without a DOM so the same code runs in Deno ----

function decodeXml(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

function cleanMarc(text: string): string {
  // MARC non-sorting markers and trailing ISBD punctuation.
  return text.replace(/[\u0098\u009c¬]/g, '').replace(/\s*[/:;,.=]\s*$/, '').trim()
}

type Fields = Map<string, Record<string, string[]>[]>

function readFields(record: string): Fields {
  const fields: Fields = new Map()
  for (const match of record.matchAll(/<(?:\w+:)?datafield\b[^>]*\btag="(\d{3})"[^>]*>([\s\S]*?)<\/(?:\w+:)?datafield>/g)) {
    const subfields: Record<string, string[]> = {}
    for (const sub of match[2].matchAll(/<(?:\w+:)?subfield\b[^>]*\bcode="(\w)"[^>]*>([\s\S]*?)<\/(?:\w+:)?subfield>/g)) {
      ;(subfields[sub[1]] ??= []).push(decodeXml(sub[2]))
    }
    fields.set(match[1], [...(fields.get(match[1]) ?? []), subfields])
  }
  return fields
}

const first = (fields: Fields, tag: string, code: string): string | undefined => fields.get(tag)?.map((f) => f[code]?.[0]).find(Boolean)

function invertName(name: string): string {
  const [last, given] = name.split(',').map((s) => s.trim())
  return given ? `${given} ${last}` : last
}

/** The reading series a DNB record names (MARC 490, 830 or 800), if any. */
function marcSeries(fields: Fields): Series | undefined {
  const statements: Series[] = []
  for (const tag of ['830', '490']) {
    for (const f of fields.get(tag) ?? []) {
      if (f.a?.[0]) statements.push({ name: cleanMarc(f.a[0]), volume: parseVolume(f.v?.[0]) })
    }
  }
  for (const f of fields.get('800') ?? []) {
    if (f.t?.[0]) statements.push({ name: cleanMarc(f.t[0]), volume: parseVolume(f.v?.[0]) })
  }
  return statements.find(isReadingSeries)
}

/** Book records from a DNB SRU answer in MARC21-xml: printed text only, with series where recorded. */
export function parseDnbRecords(xml: string): SeriesBook[] {
  const books: SeriesBook[] = []
  for (const match of xml.matchAll(/<(?:\w+:)?record\b[^>]*\btype="Bibliographic"[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)) {
    const record = match[1]
    const id = record.match(/<(?:\w+:)?controlfield\b[^>]*\btag="001"[^>]*>([^<]+)</)?.[1]
    const fields = readFields(record)
    const title = first(fields, '245', 'a')
    if (!id || !title) continue
    const content = (fields.get('336') ?? []).flatMap((f) => f.a ?? []).join(' ')
    if (content && !content.includes('Text')) continue
    // Audiobooks and e-books: only printed volumes («Band» as carrier).
    const carrier = (fields.get('338') ?? []).flatMap((f) => f.a ?? []).join(' ')
    if (carrier && !/Band|volume/i.test(carrier)) continue
    const isbn = (fields.get('020') ?? []).flatMap((f) => f.a ?? [])
      .map((i) => i.replace(/-/g, '').match(/\d{13}|\d{9}[\dX]/)?.[0]).find(Boolean)
    // An announced book carries its planned month in 263 (yyyymm), before 264 has a year.
    const planned = first(fields, '263', 'a')?.match(/^(\d{4})/)?.[1]
    const year = [...(fields.get('264') ?? []), ...(fields.get('260') ?? [])].flatMap((f) => f.c ?? [])
      .map((c) => c.match(/\d{4}/)?.[0]).find(Boolean) ?? planned
    const author = first(fields, '100', 'a') ?? first(fields, '700', 'a')
    const series = marcSeries(fields)
    books.push({
      id: `dnb:${id}`,
      title: cleanMarc(title),
      authors: author ? [invertName(cleanMarc(author))] : [],
      year: year ? Number(year) : undefined,
      isbn: isbn ?? undefined,
      language: first(fields, '041', 'a'),
      ...(series ? { series } : {}),
    })
  }
  return books
}

/** Words of a series name for a DNB title query («Kluftinger-Krimis» → tit=Kluftinger and tit=Krimis). */
export function dnbSeriesQuery(series: CollectedSeries): string {
  const words = series.name.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 4)
  const surname = series.author.split(/\s+/).pop()?.replace(/["()=<>]/g, '') ?? ''
  return [...words.map((w) => `tit="${w}"`), `per="${surname}"`, 'mat=books'].join(' and ') + ' sortBy jhr/sort.descending'
}
