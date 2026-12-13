import { describe, expect, it } from 'vitest'
import type { Book } from '../types'
import { applyYouthFilter } from './youthFilter'

const book = (id: string, subjects: string[]): Book => ({ id, title: id, authors: [], subjects, languages: [], freeToRead: false })

describe('applyYouthFilter', () => {
  const books = [book('a', ['Fantasy']), book('b', ['Erotische Literatur'])]

  it('hides books for adults and counts them', () => {
    expect(applyYouthFilter(books, true)).toEqual({ books: [books[0]], hidden: 1 })
  })

  it('shows everything when switched off', () => {
    expect(applyYouthFilter(books, false)).toEqual({ books, hidden: 0 })
  })
})
