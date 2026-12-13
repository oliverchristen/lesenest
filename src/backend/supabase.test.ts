import { describe, expect, it } from 'vitest'
import { libraryBook, shelf } from '../test/factories'
import { aiChoiceMetadata, fromBookRow, fromShelfRow, toAiChoice, toBookRow, toShelfRow } from './supabase'

describe('Supabase row mapping', () => {
  it('round-trips a library book', () => {
    const book = libraryBook({ shelfId: 'shelf-crime', status: 'reading', pinned: true, coverId: 7 })
    const row = toBookRow(book)
    expect(row).toMatchObject({ id: book.id, shelf_id: 'shelf-crime', status: 'reading', pinned: true })
    expect(row.book).not.toHaveProperty('status')
    expect(fromBookRow(row)).toEqual(book)
  })

  it('keeps the rating and reading date with the book', () => {
    const book = libraryBook({ rating: 4, readAt: '2024-03-17' })
    expect(fromBookRow(toBookRow(book))).toEqual(book)
  })

  it('round-trips shelves with and without optional fields', () => {
    for (const s of [shelf('crime'), shelf('custom', { customLabel: 'Lieblinge', auto: true })]) {
      expect(fromShelfRow(toShelfRow(s))).toEqual(s)
    }
  })
})

describe('AI suggestion consent', () => {
  const now = new Date('2026-12-13T08:00:00.000Z')

  it('records consent with date and the age confirmation', () => {
    const metadata = aiChoiceMetadata('on', now)
    expect(metadata).toEqual({ consented_at: '2026-12-13T08:00:00.000Z', adult_confirmed: true, declined_at: null })
    expect(toAiChoice(metadata)).toEqual({ consentedAt: '2026-12-13T08:00:00.000Z' })
  })

  it('withdraws consent and remembers the answer', () => {
    expect(toAiChoice(aiChoiceMetadata('off', now))).toEqual({ declinedAt: '2026-12-13T08:00:00.000Z' })
    expect(toAiChoice(aiChoiceMetadata('declined', now))).toEqual({ declinedAt: '2026-12-13T08:00:00.000Z' })
  })

  it('does not count consent without the age confirmation', () => {
    expect(toAiChoice({ consented_at: '2026-12-13T08:00:00.000Z' })).toBeUndefined()
    expect(toAiChoice(undefined)).toBeUndefined()
  })
})
