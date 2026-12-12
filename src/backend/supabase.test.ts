import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { fromBookRow, fromShelfRow, toBookRow, toShelfRow } from './supabase'

describe('Supabase row mapping', () => {
  it('round-trips a library book', () => {
    const book = libraryBook({ shelfId: 'shelf-crime', status: 'reading', pinned: true, coverId: 7 })
    const row = toBookRow(book)
    expect(row).toMatchObject({ id: book.id, shelf_id: 'shelf-crime', status: 'reading', pinned: true })
    expect(row.book).not.toHaveProperty('status')
    expect(fromBookRow(row)).toEqual(book)
  })

  it('round-trips shelves with and without optional fields', () => {
    for (const s of [shelf('crime'), shelf('custom', { customLabel: 'Lieblinge', auto: true })]) {
      expect(fromShelfRow(toShelfRow(s))).toEqual(s)
    }
  })
})
