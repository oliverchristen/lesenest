import type { ReadingStatus } from '../types'
import { toIsbn13 } from '../scanner/isbn'

/** One book from a Goodreads library export («My Books → Import and export»). */
export interface GoodreadsEntry {
  goodreadsId: string
  title: string
  authors: string[]
  isbn?: string
  /** 1 to 5 stars; missing when the book was not rated. */
  rating?: number
  status: ReadingStatus
  /** Day the book was finished (YYYY-MM-DD). */
  readAt?: string
  /** When the book went onto Goodreads, as an ISO time. */
  addedAt?: string
  pages?: number
  year?: number
}

export class NotGoodreadsError extends Error {
  constructor() {
    super('Not a Goodreads library export')
  }
}

/** Splits CSV text into rows of fields (RFC 4180: quoted fields may hold commas, quotes and line breaks). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const input = text.replace(/^﻿/, '')
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim()))
}

/** Goodreads writes ISBNs as spreadsheet formulas: ="9783442267743". */
function isbnFrom(raw: string | undefined): string | undefined {
  const digits = raw?.replace(/^=?"?|"$/g, '').trim()
  return (digits && toIsbn13(digits)) || undefined
}

/** Goodreads dates look like 2024/03/17; some exports leave out the day or month. */
function dateFrom(raw: string | undefined): string | undefined {
  const match = raw?.trim().match(/^(\d{4})[/-](\d{1,2})(?:[/-](\d{1,2}))?$/)
  if (!match) return undefined
  const [, y, m, d = '1'] = match
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  return Number.isNaN(Date.parse(date)) ? undefined : date
}

function numberFrom(raw: string | undefined): number | undefined {
  const n = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

const STATUS: Record<string, ReadingStatus> = { read: 'read', 'currently-reading': 'reading', 'to-read': 'wantToRead' }

/** Reads a Goodreads library export. Throws NotGoodreadsError for any other file. */
export function parseGoodreads(text: string): GoodreadsEntry[] {
  const [header, ...rows] = parseCsv(text)
  const column = new Map((header ?? []).map((name, i) => [name.trim(), i]))
  if (!column.has('Title') || !column.has('Author') || !column.has('Exclusive Shelf')) throw new NotGoodreadsError()
  const get = (row: string[], name: string) => {
    const i = column.get(name)
    return i === undefined ? undefined : row[i]?.trim()
  }

  return rows.flatMap((row): GoodreadsEntry[] => {
    const title = get(row, 'Title')
    if (!title) return []
    const authors = [get(row, 'Author'), ...(get(row, 'Additional Authors') ?? '').split(',')]
      .map((a) => a?.trim().replace(/\s+/g, ' '))
      .filter((a): a is string => Boolean(a))
    const rating = numberFrom(get(row, 'My Rating'))
    const added = dateFrom(get(row, 'Date Added'))
    const entry: GoodreadsEntry = {
      goodreadsId: get(row, 'Book Id') || title,
      title,
      authors: [...new Set(authors)],
      // Shelves of one's own (e.g. «favourites») are not exclusive: such books are kept without a status.
      status: STATUS[get(row, 'Exclusive Shelf') ?? ''] ?? 'none',
    }
    const isbn = isbnFrom(get(row, 'ISBN13')) ?? isbnFrom(get(row, 'ISBN'))
    if (isbn) entry.isbn = isbn
    if (rating && rating <= 5) entry.rating = rating
    const readAt = dateFrom(get(row, 'Date Read'))
    if (readAt) entry.readAt = readAt
    if (added) entry.addedAt = `${added}T12:00:00.000Z`
    const pages = numberFrom(get(row, 'Number of Pages'))
    if (pages) entry.pages = pages
    const year = numberFrom(get(row, 'Original Publication Year')) ?? numberFrom(get(row, 'Year Published'))
    if (year) entry.year = year
    return [entry]
  })
}
