import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchOpenLibrary } from '../api/openLibrary'
import { findSuggestedBook, suggestFromOpenLibrary } from './openLibrary'

const doc = (key: string, title: string, author: string, edition?: object) => ({
  key, title, author_name: [author], cover_i: 1, language: ['rus', 'ger'], editions: { docs: edition ? [{ key: key.replace('works', 'books'), ...edition }] : [] },
})
const docs = [
  doc('/works/1', 'Идиот', 'Фёдор Достоевский', { title: 'Der Idiot', language: ['ger'] }),
  doc('/works/2', 'Дядя Ваня', 'Антон Павлович Чехов'),
  doc('/works/3', 'Le Horla', 'Guy de Maupassant'),
  doc('/works/4', '羊をめぐる冒険', '村上春樹', { title: 'Wilde Schafsjagd', language: ['ger'] }),
  doc('/works/5', 'Faust', 'Johann Wolfgang von Goethe', { title: 'Faust', language: ['ger'], cover_i: 5 }),
  doc('/works/7', 'Oliver Twist', 'Charles Dickens', { title: 'Oliver Twist', language: ['ger'] }),
]

function stubSearch() {
  const german = { description: 'Die Geschichte von einem Mann, der mit sich und der Welt nicht im Reinen ist.' }
  const english = { description: 'The story of a man who is not at peace with the world and his place in it.' }
  const texts = { '/works/1': english, '/books/1': german, '/works/5': german, '/works/7': english }
  const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('get_many') ? { result: texts } : {
    docs: docs.map((d) => ({ ...d, editions: { docs: d.editions.docs.map((e) => ({ ...e, ebook_access: 'public' })) } })),
  })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
afterEach(() => vi.unstubAllGlobals())

describe('suggestions in the reader\'s language', () => {
  it('leaves out works without an edition or a text in it, and writes Russian names in Latin letters', async () => {
    stubSearch()
    const { books } = await suggestFromOpenLibrary([], 'de')
    expect(books.map((b) => [b.title, b.authors[0]])).toEqual([['Der Idiot', 'Fjodor Dostojewski'], ['Faust', 'Johann Wolfgang von Goethe']])
  })

  it('finds a title the AI suggested in the reader\'s language or in English, but in no other', async () => {
    const fetchMock = stubSearch()
    expect((await findSuggestedBook('Der Idiot', 'Fjodor Dostojewski', 'ger'))?.id).toBe('/works/1')
    expect(await findSuggestedBook('Onkel Wanja', 'Anton Tschechow', 'ger')).toBeNull()
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get('language'))).toEqual(['ger', 'ger', 'eng'])
    docs.push(doc('/works/6', 'Mort', 'Terry Pratchett', { title: 'Mort', language: ['eng'] }))
    expect(await findSuggestedBook('Mort', 'Terry Pratchett', 'ger')).toMatchObject({ id: '/works/6', language: 'eng' })
    docs.pop()
  })
})

describe('searchOpenLibrary and Cyrillic', () => {
  const params = { text: 'x', field: 'all', freeOnly: false, language: 'any' } as const
  it('drops Cyrillic titles, and the cover of the Russian work', async () => {
    stubSearch()
    const books = await searchOpenLibrary(params)
    expect(books.map((b) => b.id)).toEqual(['/works/1', '/works/3', '/works/4', '/works/5', '/works/7'])
    expect(books[0].coverId).toBeUndefined()
    expect(books[3].coverId).toBe(5)
  })

  it('still finds a scanned Russian book, in Latin letters', async () => {
    stubSearch()
    const books = await searchOpenLibrary({ ...params, field: 'isbn' })
    expect(books.find((b) => b.id === '/works/2')).toMatchObject({ title: 'Djadja Wanja', authors: ['Anton Tschechow'] })
  })
})
