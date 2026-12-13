import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import type { Book } from '../types'
import { isUnsuitable, libraryFingerprint, rankSuggestions, tasteProfile } from './taste'

const book = (overrides: Partial<Book>): Book => ({ id: '/works/X', title: 'X', authors: ['A'], subjects: [], languages: [], freeToRead: false, ...overrides })

describe('tasteProfile', () => {
  it('ranks authors and telling subjects, skipping generic ones', () => {
    const books = [
      libraryBook({ id: '1', authors: ['Friedrich Dürrenmatt'], subjects: ['Fiction', 'Detective and mystery stories', 'Switzerland'], status: 'read' }),
      libraryBook({ id: '2', authors: ['Friedrich Dürrenmatt'], subjects: ['Detective and mystery stories', 'Accessible book'] }),
      libraryBook({ id: '3', authors: ['Agatha Christie'], subjects: ['Detective and mystery stories', 'nyt:mass-market-paperback'], language: 'eng' }),
    ]
    const profile = tasteProfile(books, 'de')
    expect(profile.authors[0]).toBe('Friedrich Dürrenmatt')
    expect(profile.subjects[0]).toBe('detective and mystery stories')
    expect(profile.subjects).not.toContain('fiction')
    expect(profile.subjects).not.toContain('accessible book')
    expect(profile.language).toBe('ger')
  })

  it('falls back to the UI language', () => {
    expect(tasteProfile([], 'fr').language).toBe('fre')
    expect(tasteProfile([], 'rm').language).toBe('ger')
  })
})

describe('isUnsuitable', () => {
  it('catches adult subjects and titles in several languages', () => {
    expect(isUnsuitable(book({ subjects: ['Erotic literature'] }))).toBe(true)
    expect(isUnsuitable(book({ subjects: ['Erotik'] }))).toBe(true)
    expect(isUnsuitable(book({ subjects: ['Sex instruction'] }))).toBe(true)
    expect(isUnsuitable(book({ title: 'Porno', subjects: [] }))).toBe(true)
  })

  it('leaves ordinary books alone', () => {
    expect(isUnsuitable(book({ title: 'Heidi', subjects: ['Switzerland', 'Love stories', 'Grandfathers'] }))).toBe(false)
    expect(isUnsuitable(book({ title: 'Murder in Essex', subjects: ['Detective and mystery stories'] }))).toBe(false)
  })
})

describe('rankSuggestions', () => {
  const profile = { authors: ['Friedrich Dürrenmatt'], subjects: ['switzerland'] }

  it('drops owned works, unsuitable books and books without author', () => {
    const library = [libraryBook({ id: '/works/1', title: 'Der Richter und sein Henker', authors: ['Friedrich Dürrenmatt'] })]
    const ranked = rankSuggestions([
      book({ id: '/works/1', title: 'Der Richter und sein Henker', authors: ['Friedrich Dürrenmatt'] }),
      book({ id: '/works/9', title: 'Der Richter und sein Henker: Roman', authors: ['Friedrich Dürrenmatt'] }),
      book({ id: '/works/2', title: 'Das Versprechen', authors: ['Friedrich Dürrenmatt'] }),
      book({ id: '/works/3', title: 'Nacht', authors: ['N'], subjects: ['Erotic stories'] }),
      book({ id: '/works/4', title: 'Ohne', authors: [] }),
    ], library, profile)
    expect(ranked.map((b) => b.id)).toEqual(['/works/2'])
  })

  it('prefers favourite authors and subjects, at most two books per author', () => {
    const ranked = rankSuggestions([
      book({ id: 'a', authors: ['Someone'], title: 'A' }),
      book({ id: 'b', authors: ['Friedrich Dürrenmatt'], title: 'B' }),
      book({ id: 'c', authors: ['Friedrich Dürrenmatt'], title: 'C' }),
      book({ id: 'd', authors: ['Friedrich Dürrenmatt'], title: 'D' }),
      book({ id: 'e', authors: ['Other'], title: 'E', subjects: ['Switzerland'] }),
    ], [], profile)
    expect(ranked.map((b) => b.id)).toEqual(['b', 'c', 'e', 'a'])
  })
})

describe('libraryFingerprint', () => {
  it('changes with the books, not their order', () => {
    const a = libraryBook({ id: '1' })
    const b = libraryBook({ id: '2' })
    expect(libraryFingerprint([a, b])).toBe(libraryFingerprint([b, a]))
    expect(libraryFingerprint([a])).not.toBe(libraryFingerprint([a, b]))
  })
})
