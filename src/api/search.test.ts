// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchBooks } from './search'
import type { SearchParams } from './openLibrary'

const params: SearchParams = { text: 'Tschick', field: 'all', freeOnly: false, language: 'ger' }

function marcRecord(id: string, fields: Record<string, string>, types = 'Text'): string {
  const datafields = Object.entries(fields)
    .map(([key, value]) => {
      const [tag, code] = key.split('$')
      return `<datafield tag="${tag}"><subfield code="${code}">${value}</subfield></datafield>`
    })
    .join('')
  return `<record type="Bibliographic"><controlfield tag="001">${id}</controlfield>${datafields}<datafield tag="336"><subfield code="a">${types}</subfield></datafield></record>`
}

const dnbXml = `<?xml version="1.0"?><searchRetrieveResponse><records>
  <record><recordData>${marcRecord('1', { '245$a': 'Tschick', '100$a': 'Herrndorf, Wolfgang', '020$a': '978-3-499-01321-8', '041$a': 'ger', '264$c': '2023' })}</recordData></record>
  <record><recordData>${marcRecord('2', { '245$a': 'Tschick', '100$a': 'Herrndorf, Wolfgang', '041$a': 'ger', '264$c': '2010', '830$a': 'Tschick-Reihe' })}</recordData></record>
  <record><recordData>${marcRecord('3', { '245$a': 'Tschick - Hörspiel', '100$a': 'Herrndorf, Wolfgang', '041$a': 'ger' }, 'gesprochenes Wort')}</recordData></record>
  <record><recordData>${marcRecord('4', { '245$a': 'Textanalyse und Interpretation zu Wolfgang Herrndorf, Tschick', '100$a': 'Möbius, Thomas', '041$a': 'ger' })}</recordData></record>
  <record><recordData>${marcRecord('5', { '245$a': 'Killer-Tschick', '100$a': 'Loibelsberger, Gerhard', '041$a': 'ger' })}</recordData></record>
</records></searchRetrieveResponse>`

const gutenbergXml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
  <entry><id>https://www.gutenberg.org/ebooks/5323.opds</id><title>Effi Briest (German)</title><content type="text">Theodor Fontane</content></entry>
</feed>`

const openLibraryJson = {
  docs: [
    { key: '/works/OL1W', title: 'Tschick', author_name: ['Wolfgang Herrndorf'], cover_i: 42, isbn: ['9783499013218'], language: ['ger'] },
  ],
}

function mockFetch(overrides: Partial<Record<'openlibrary' | 'dnb' | 'gutenberg' | 'helveticat', () => Response>> = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('openlibrary.org')) return overrides.openlibrary?.() ?? new Response(JSON.stringify(openLibraryJson))
    if (url.includes('dnb.de')) return overrides.dnb?.() ?? new Response(dnbXml)
    if (url.includes('gutenberg.org')) return overrides.gutenberg?.() ?? new Response(gutenbergXml)
    if (url.includes('helveticat')) return overrides.helveticat?.() ?? new Response('<records/>')
    throw new Error(`unexpected ${url}`)
  }))
}

afterEach(() => vi.unstubAllGlobals())

describe('searchBooks', () => {
  it('merges the same work found in several catalogues', async () => {
    mockFetch()
    const books = await searchBooks(params)
    expect(books.filter((b) => b.title === 'Tschick')).toHaveLength(1)
    // The Open Library record keeps its cover id.
    expect(books[0]).toMatchObject({ title: 'Tschick', coverId: 42 })
    // The series another edition records travels along, for the check for new volumes.
    expect(books[0].series).toEqual({ name: 'Tschick-Reihe', volume: undefined })
  })

  it('keeps different books apart that share a main title', async () => {
    const docs = [
      { key: '/works/OL2W', title: 'Star Wars: Die dunkle Bedrohung', author_name: ['Terry Brooks'] },
      { key: '/works/OL3W', title: 'Star Wars: Die Rückkehr', author_name: ['Terry Brooks'] },
      { key: '/works/OL4W', title: 'Tschick: Roman', author_name: ['Wolfgang Herrndorf'] },
    ]
    mockFetch({ openlibrary: () => new Response(JSON.stringify({ docs })), gutenberg: () => new Response('<feed/>') })
    const titles = (await searchBooks(params)).map((b) => b.title)
    expect(titles.filter((t) => t.startsWith('Star Wars'))).toHaveLength(2)
    // A subtitle alone does not make another work.
    expect(titles.filter((t) => t.startsWith('Tschick'))).toHaveLength(1)
  })

  it('leaves out translations that only list the filtered language as their original', async () => {
    const docs = [{
      key: '/works/OL5W', title: 'Heidi', author_name: ['Johanna Spyri'], language: ['eng', 'ger'],
      editions: { docs: [{ key: '/books/OL6M', title: 'Heidi', language: ['eng', 'ger'], ebook_access: 'public' }] },
    }]
    mockFetch({ openlibrary: () => new Response(JSON.stringify({ docs })), dnb: () => new Response('<records/>'), gutenberg: () => new Response('<feed/>') })
    expect(await searchBooks({ ...params, text: 'Heidi' })).toHaveLength(0)
    expect(await searchBooks({ ...params, text: 'Heidi', language: 'any' })).toHaveLength(1)
  })

  it('finds Romansh books, also bilingual ones', async () => {
    const docs = [{
      key: '/works/OL7W', title: 'Le petit prince', author_name: ['Antoine de Saint-Exupéry'], language: ['fre', 'ger', 'roh'],
      editions: { docs: [{ key: '/books/OL8M', title: 'Il pitschen prinzi', language: ['roh'] }] },
    }, {
      key: '/works/OL9W', title: 'Der Nachkomme', author_name: ['Cla Biert'], language: ['ger', 'roh'],
      editions: { docs: [{ key: '/books/OL9M', title: 'Der Nachkomme', language: ['ger', 'roh'] }] },
    }]
    const bilingual = marcRecord('6', { '245$a': 'Uorsin', '100$a': 'Chönz, Selina' })
      .replace('</record>', '<datafield tag="041"><subfield code="a">ger</subfield><subfield code="a">roh</subfield></datafield></record>')
    const german = marcRecord('7', { '245$a': 'Schellen-Ursli', '100$a': 'Chönz, Selina', '041$a': 'ger' })
    mockFetch({ openlibrary: () => new Response(JSON.stringify({ docs })), dnb: () => new Response(`<records>${bilingual}${german}</records>`) })
    const books = await searchBooks({ ...params, text: 'prinzi', language: 'roh' })
    expect(books.map((b) => b.title).sort()).toEqual(['Der Nachkomme', 'Il pitschen prinzi', 'Uorsin'])
    expect(books.every((b) => b.language === 'roh')).toBe(true)
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)))
    expect(urls.find((u) => u.host === 'openlibrary.org')?.searchParams.get('q')).toBe('prinzi language:roh')
    expect(urls.find((u) => u.host === 'services.dnb.de')?.searchParams.get('query')).toContain('spr=roh')
    expect(urls.some((u) => u.host === 'www.gutenberg.org')).toBe(false)
  })

  it('asks the Swiss National Library for Romansh books only', async () => {
    const record = (leader: string, id: string, title: string, type = 'txt') => `<record><recordData><record xmlns="http://www.loc.gov/MARC21/slim">
      <leader>${leader}</leader><controlfield tag="001">${id}</controlfield>
      <datafield tag="100"><subfield code="a">Biert, Cla</subfield></datafield>
      <datafield tag="245"><subfield code="a">${title} /</subfield></datafield>
      <datafield tag="300"><subfield code="a">200 p.</subfield></datafield>
      <datafield tag="336"><subfield code="b">${type}</subfield></datafield></record></recordData></record>`
    const book = '02217nam a2200589 a 4500'
    const xml = `<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><records>${[
      record(book, '1', 'Fain manü'), record(book, '2', '&lt;&lt;Fain&gt;&gt; manu\u0308'), record('02217naa a2200589 a 4500', '3', 'In artitgel'), record(book, '4', 'In disc', 'spw'),
    ].join('')}</records></searchRetrieveResponse>`
    const down = () => new Response('', { status: 503 })
    mockFetch({ openlibrary: down, dnb: down, helveticat: () => new Response(xml) })
    const books = await searchBooks({ ...params, text: 'Cla Biert', field: 'author', language: 'roh' })
    expect(books).toEqual([expect.objectContaining({ title: 'Fain manü', authors: ['Cla Biert'], pages: 200, language: 'roh', source: 'helveticat' })])
    const asked = () => vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url))).filter((u) => u.host === 'helveticat.nb.admin.ch')
    expect(asked()[0].searchParams.get('query')).toBe('alma.creator="Cla" and alma.creator="Biert" and alma.language=roh and alma.mms_material_type=BK')

    mockFetch()
    await searchBooks(params)
    expect(asked()).toHaveLength(0)

    mockFetch({ openlibrary: down, dnb: down, helveticat: down })
    await expect(searchBooks({ ...params, language: 'roh' })).rejects.toThrow()
  })

  it('leaves out audiobooks from the DNB', async () => {
    mockFetch()
    const books = await searchBooks(params)
    expect(books.some((b) => b.title.includes('Hörspiel'))).toBe(false)
  })

  it('ranks study guides below the book itself', async () => {
    mockFetch()
    const titles = (await searchBooks(params)).map((b) => b.title)
    expect(titles.indexOf('Tschick')).toBeLessThan(titles.findIndex((t) => t.startsWith('Textanalyse')))
  })

  it('still answers when one catalogue is down', async () => {
    mockFetch({ openlibrary: () => new Response('', { status: 503 }) })
    const books = await searchBooks(params)
    expect(books[0]).toMatchObject({ title: 'Tschick', source: 'dnb', authors: ['Wolfgang Herrndorf'] })
  })

  it('reads the page count of new and old library records', async () => {
    const record = (pages: string) => () => new Response(`<records>${marcRecord('1', { '245$a': 'Tschick', '100$a': 'Herrndorf, Wolfgang', '300$a': pages })}</records>`)
    const none = () => new Response('', { status: 503 })
    for (const [text, pages] of [['254 Seiten', 254], ['186 S.', 186], ['VIII, 240 S.', 240], ['[96] S.', 96], ['156, [16] S.', 156], ['1 Band (240 Seiten)', 240], ['11 Bände', undefined], ['1 CD', undefined]] as const) {
      mockFetch({ openlibrary: none, gutenberg: none, dnb: record(text) })
      expect((await searchBooks(params))[0].pages).toBe(pages)
    }
  })

  it('fails only when every catalogue fails', async () => {
    const down = () => new Response('', { status: 503 })
    mockFetch({ openlibrary: down, dnb: down, gutenberg: down })
    await expect(searchBooks(params)).rejects.toThrow()
  })

  it('offers free Gutenberg books with a read link', async () => {
    mockFetch({ openlibrary: () => new Response(JSON.stringify({ docs: [] })) })
    const books = await searchBooks({ ...params, text: 'Effi Briest', freeOnly: true })
    expect(books).toEqual([
      expect.objectContaining({ title: 'Effi Briest', freeToRead: true, readLink: 'https://www.gutenberg.org/ebooks/5323.html.images' }),
    ])
  })

  it('looks up an ISBN by number in every catalogue', async () => {
    mockFetch()
    const books = await searchBooks({ text: '9783499013218', field: 'isbn', freeOnly: false, language: 'ger' })
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => decodeURIComponent(String(url)))
    expect(urls.some((u) => u.includes('dnb.de') && u.includes('num="9783499013218"') && !u.includes('spr='))).toBe(true)
    expect(urls.some((u) => u.includes('openlibrary.org') && u.includes('isbn=9783499013218'))).toBe(true)
    expect(urls.some((u) => u.includes('gutenberg.org'))).toBe(false)
    expect(books[0]).toMatchObject({ title: 'Tschick', isbn: '9783499013218' })
  })
})
