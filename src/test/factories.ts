import type { LibraryBook, Shelf } from '../types'

export function libraryBook(overrides: Partial<LibraryBook> = {}): LibraryBook {
  return {
    id: '/works/OL1W',
    title: 'Tschick',
    authors: ['Wolfgang Herrndorf'],
    subjects: [],
    languages: ['ger'],
    language: 'ger',
    freeToRead: false,
    shelfId: null,
    status: 'none',
    pinned: false,
    addedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

export function shelf(category: string, overrides: Partial<Shelf> = {}): Shelf {
  return { id: `shelf-${category}`, category, ...overrides }
}
