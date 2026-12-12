import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { applyChanges, diffLibrary, hasChanges, mergeLibraries } from './diff'
import type { LibraryState } from './types'

const shelf = { id: 'shelf-crime', category: 'crime' }

describe('diffLibrary', () => {
  it('finds added, changed and removed books and shelves', () => {
    const before: LibraryState = { books: [libraryBook({ id: 'a' }), libraryBook({ id: 'b' })], shelves: [shelf] }
    const after: LibraryState = { books: [libraryBook({ id: 'a', status: 'read' }), libraryBook({ id: 'c' })], shelves: [] }
    const changes = diffLibrary(before, after)
    expect(changes.upsertBooks.map((b) => b.id)).toEqual(['a', 'c'])
    expect(changes.deleteBooks).toEqual(['b'])
    expect(changes.upsertShelves).toEqual([])
    expect(changes.deleteShelves).toEqual(['shelf-crime'])
  })

  it('reports nothing for an unchanged library', () => {
    const state: LibraryState = { books: [libraryBook({ id: 'a' })], shelves: [shelf] }
    expect(hasChanges(diffLibrary(state, structuredClone(state)))).toBe(false)
  })
})

describe('mergeLibraries', () => {
  it('keeps the preferred copy of shared books and adds the rest', () => {
    const server: LibraryState = { books: [libraryBook({ id: 'a', status: 'read' })], shelves: [shelf] }
    const guest: LibraryState = { books: [libraryBook({ id: 'a' }), libraryBook({ id: 'b' })], shelves: [shelf] }
    const merged = mergeLibraries(server, guest)
    expect(merged.books.map((b) => [b.id, b.status])).toEqual([['a', 'read'], ['b', 'none']])
    expect(merged.shelves).toHaveLength(1)
  })
})

describe('applyChanges', () => {
  it('replays a diff on another copy', () => {
    const before: LibraryState = { books: [libraryBook({ id: 'a' }), libraryBook({ id: 'b' })], shelves: [] }
    const after: LibraryState = { books: [libraryBook({ id: 'a', status: 'read' }), libraryBook({ id: 'c' })], shelves: [shelf] }
    const other: LibraryState = { books: [libraryBook({ id: 'b' }), libraryBook({ id: 'a' }), libraryBook({ id: 'd' })], shelves: [] }
    const result = applyChanges(other, diffLibrary(before, after))
    expect(result.books.map((b) => [b.id, b.status])).toEqual([['a', 'read'], ['d', 'none'], ['c', 'none']])
    expect(result.shelves).toEqual([shelf])
  })
})
