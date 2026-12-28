import { afterEach, describe, expect, it, vi } from 'vitest'
import { libraryBook } from '../test/factories'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function stubFetch(delay = 0) {
  const fetchMock = vi.fn(async (url: string) => {
    if (delay) await new Promise((r) => setTimeout(r, delay))
    return new Response(JSON.stringify({ description: `About ${url}` }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('descriptions', () => {
  it('fetches a description once and knows it afterwards', async () => {
    const fetchMock = stubFetch()
    const { loadDescription, knownDescription } = await import('./openLibrary')
    const book = libraryBook({ id: '/works/OL7W' })
    expect(knownDescription(book)).toBeUndefined()
    const [a, b] = await Promise.all([loadDescription(book), loadDescription(book)])
    expect(a).toEqual(b)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(knownDescription(book)?.text).toContain('/works/OL7W')
  })

  /** Answers the batch requests of Open Library: every record named in `texts` has that text. */
  function stubBatches(texts: Record<string, string>, moved: Record<string, string> = {}) {
    const fetchMock = vi.fn(async (url: string) => {
      const params = new URL(url).searchParams
      const describe = (key: string) => (moved[key] ? { location: moved[key] } : { description: texts[key] })
      if (url.includes('/api/get_many')) {
        const keys = JSON.parse(params.get('keys')!) as string[]
        return new Response(JSON.stringify({ result: Object.fromEntries(keys.map((k) => [k, describe(k)])) }))
      }
      if (url.includes('/api/books')) return new Response(JSON.stringify(Object.fromEntries(params.get('bibkeys')!.split(',').map((k) => [k, { details: describe(k) }]))))
      return new Response(JSON.stringify({ description: `Alone ${url}` }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('prefetches many books with one request per kind of number', async () => {
    const fetchMock = stubBatches({ '/works/OL1W': 'Das ist der Text und er ist gut.', 'ISBN:978': 'Das ist ein Buch und es ist alt.', '/works/OL9W': 'Das ist der Text und er ist neu.' }, { '/works/OL2W': '/works/OL9W' })
    const { prefetchDetails, loadDescription } = await import('./openLibrary')
    const books = [
      libraryBook({ id: '/works/OL1W' }), libraryBook({ id: '/works/OL2W' }), libraryBook({ id: '/works/OL3W' }),
      libraryBook({ id: 'dnb/1', source: 'dnb', isbn: '978' }), libraryBook({ id: 'gutenberg/1', source: 'gutenberg' }),
    ]
    prefetchDetails(books)
    const found = await Promise.all(books.map(loadDescription))
    expect(found.map((d) => d?.text.split(' ').pop())).toEqual(['gut.', 'neu.', undefined, 'alt.', undefined])
    // The records, the editions by ISBN, and the place a merged work moved to.
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('tries a book on its own when its batch fails', async () => {
    const fetchMock = stubBatches({})
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { prefetchDetails, loadDescription } = await import('./openLibrary')
    const book = libraryBook({ id: '/works/OL1W' })
    prefetchDetails([book])
    expect((await loadDescription(book))?.text).toContain('Alone')
  })

  it('tries a failed book again', async () => {
    const fetchMock = stubFetch()
    const { loadDescription } = await import('./openLibrary')
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const book = libraryBook({ id: '/works/OL99W' })
    await expect(loadDescription(book)).rejects.toThrow('offline')
    await expect(loadDescription(book)).resolves.toMatchObject({ text: expect.stringContaining('OL99W') })
  })

  it('knows a description, or that there is none, in later visits', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
    stubBatches({ '/works/OL1W': 'Das ist der Text und er ist gut.' })
    const books = [libraryBook({ id: '/works/OL1W' }), libraryBook({ id: '/works/OL2W' })]
    const first = await import('./openLibrary')
    await first.preloadDescriptions(books)
    vi.resetModules()
    const later = await import('./openLibrary')
    expect(books.map((b) => later.knownDescription(b)?.text ?? null)).toEqual(['Das ist der Text und er ist gut.', null])
    expect(later.hasDescription(books[1])).toBe(true)
  })

  it('loads the large cover of a prefetched book once', async () => {
    stubFetch()
    const sources: string[] = []
    vi.stubGlobal('Image', class { decoding = ''; set src(url: string) { sources.push(url) } })
    const { prefetchDetails } = await import('./openLibrary')
    const book = libraryBook({ id: '/works/OL5W', coverId: 42 })
    prefetchDetails([book])
    prefetchDetails([book])
    expect(sources).toEqual(['https://covers.openlibrary.org/b/id/42-L.jpg'])
  })
})
