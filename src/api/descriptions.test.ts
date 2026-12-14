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

  it('prefetches a few at a time and tries a failed one again', async () => {
    const fetchMock = stubFetch(5)
    const { prefetchDetails, loadDescription } = await import('./openLibrary')
    const books = Array.from({ length: 5 }, (_, i) => libraryBook({ id: `/works/OL${i}W` }))
    prefetchDetails(books)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const other = libraryBook({ id: '/works/OL99W' })
    await expect(loadDescription(other)).rejects.toThrow('offline')
    await expect(loadDescription(other)).resolves.toMatchObject({ text: expect.stringContaining('OL99W') })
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
