// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { libraryBook } from '../test/factories'
import { findPageCount } from './pageCount'

const record = (extent: string, title = 'Tschick') => `<records><record type="Bibliographic"><controlfield tag="001">1</controlfield>
  <datafield tag="245"><subfield code="a">${title}</subfield></datafield><datafield tag="100"><subfield code="a">Herrndorf, Wolfgang</subfield></datafield>
  <datafield tag="300"><subfield code="a">${extent}</subfield></datafield></record></records>`

function mock(answer: (url: string) => string | null) {
  const fetched = vi.fn(async (url: string) => {
    const body = answer(decodeURIComponent(String(url)).replaceAll('+', ' '))
    return body === null ? new Response('', { status: 503 }) : new Response(body)
  })
  vi.stubGlobal('fetch', fetched)
  return fetched
}
const empty = (url: string) => (url.includes('openlibrary') ? '{"docs":[]}' : '<records/>')

afterEach(() => vi.unstubAllGlobals())

describe('findPageCount', () => {
  it('reads the own record of a DNB book', async () => {
    const fetched = mock((url) => (url.includes('idn=42') ? record('156, [16] S.') : null))
    expect(await findPageCount(libraryBook({ id: 'dnb:42' }))).toBe(156)
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  it('reads the median of an Open Library work', async () => {
    mock((url) => (url.includes('q=key:"/works/OL1W"') ? '{"docs":[{"key":"/works/OL1W","number_of_pages_median":254}]}' : null))
    expect(await findPageCount(libraryBook())).toBe(254)
  })

  it('goes on with the ISBN, then with title and author', async () => {
    mock((url) => (url.includes('num="978"') ? record('99 S.') : empty(url)))
    expect(await findPageCount(libraryBook({ id: 'dnb:42', isbn: '978' }))).toBe(99)
    mock((url) => (url.includes('woe=') ? record('254 Seiten') : empty(url)))
    expect(await findPageCount(libraryBook({ id: 'dnb:42' }))).toBe(254)
  })

  it('does not take the count of a book with another title', async () => {
    mock((url) => (url.includes('woe=') ? record('80 Seiten', 'Tschick Lesebuch') : empty(url)))
    expect(await findPageCount(libraryBook({ id: 'dnb:42' }))).toBeUndefined()
  })

  it('tells an unknown count from a failed request', async () => {
    mock(empty)
    expect(await findPageCount(libraryBook({ id: 'dnb:42' }))).toBeUndefined()
    mock((url) => (url.includes('idn=') ? null : empty(url)))
    await expect(findPageCount(libraryBook({ id: 'dnb:42' }))).rejects.toThrow()
  })
})
