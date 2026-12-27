// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { libraryBook } from '../test/factories'
import { findGermanBlurb } from './blurb'

afterEach(() => vi.unstubAllGlobals())

const field = (tag: string, subs: Record<string, string>) =>
  `<datafield tag="${tag}">${Object.entries(subs).map(([c, v]) => `<subfield code="${c}">${v}</subfield>`).join('')}</datafield>`

function record(id: string, title: string, year: number, { subtitle = '', blurb = true } = {}) {
  return `<record type="Bibliographic"><controlfield tag="001">${id}</controlfield>${field('245', { a: title, b: subtitle })}${field('264', { c: String(year) })}${field('336', { b: 'txt' })}${blurb ? field('856', { u: `https://services.dnb.de/plus/idn/${id}/blurb/` }) : ''}</record>`
}

function stubDnb(...records: string[]) {
  const fetchMock = vi.fn(async (_url: string) => new Response(`<r>${records.join('')}</r>`))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const book = libraryBook({ title: 'Der Prozess: Roman', authors: ['Franz Kafka'], language: 'ger' })

describe('findGermanBlurb', () => {
  it('links the newest published edition of the same title', async () => {
    const fetchMock = stubDnb(
      record('1', 'Der Prozess', new Date().getFullYear() + 1),
      record('2', 'Der Prozess', 2024, { subtitle: 'Textanalyse und Interpretation' }),
      record('3', 'Der Prozess gegen Kafka', 2023),
      record('4', 'Der Prozess', 2022, { blurb: false }),
      record('5', 'Der Prozess', 2010),
      record('6', 'Der Prozess', 2020),
    )
    await expect(findGermanBlurb(book)).resolves.toBe('https://services.dnb.de/plus/idn/6/blurb/')
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('query')).toContain('tit="prozess" and per="kafka" and spr=ger')
  })

  it('finds nothing without an author or a matching edition', async () => {
    const fetchMock = stubDnb(record('3', 'Der Prozess gegen Kafka', 2023))
    await expect(findGermanBlurb({ ...book, authors: [] })).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(findGermanBlurb(book)).resolves.toBeNull()
  })
})
