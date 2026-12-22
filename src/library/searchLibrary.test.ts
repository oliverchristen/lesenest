import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { searchLibrary } from './searchLibrary'

const books = [
  libraryBook({ id: 'visit', title: 'Der Besuch der alten Dame', authors: ['Friedrich Dürrenmatt'], isbn: '9783257230451' }),
  libraryBook({ id: 'heidi', title: 'Heidi', authors: ['Johanna Spyri'] }),
  libraryBook({ id: 'heidi2', title: 'Heidi kann brauchen, was es gelernt hat', authors: ['Johanna Spyri'] }),
  libraryBook({ id: 'milk', title: 'Milchgeld', authors: ['Volker Klüpfel', 'Michael Kobr'], series: { name: 'Kluftinger', volume: 1 } }),
  libraryBook({ id: 'street', title: 'Die Straße', authors: ['Cormac McCarthy'] }),
]
const find = (text: string) => searchLibrary(books, text).map((b) => b.id)

describe('searchLibrary', () => {
  it('finds nothing for an empty query', () => {
    expect(find('')).toEqual([])
    expect(find(' – ')).toEqual([])
  })

  it('finds by title, author and series, ignoring case and accents', () => {
    expect(find('BESUCH')).toEqual(['visit'])
    expect(find('durrenmatt')).toEqual(['visit'])
    expect(find('kluftinger')).toEqual(['milk'])
    expect(find('strasse')).toEqual(['street'])
  })

  it('needs every word, across title and author', () => {
    expect(find('spyri gelernt')).toEqual(['heidi2'])
    expect(find('spyri milchgeld')).toEqual([])
  })

  it('puts the exact title first and matches inside a word last', () => {
    expect(find('heidi')).toEqual(['heidi', 'heidi2'])
    expect(find('da')).toEqual(['visit'])
    expect(find('ka')[0]).toBe('heidi2')
  })

  it('finds an ISBN with or without hyphens', () => {
    expect(find('978-3-257-23045-1')).toEqual(['visit'])
  })
})
