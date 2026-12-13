import { describe, expect, it } from 'vitest'
import {
  collectedSeries, dnbSeriesQuery, dnbWorkQuery, isReadingSeries, reissued, newVolumes, parseDnbRecords, parseSeriesStatement, parseVolume,
  seriesFromTitle, seriesKey, type SeriesBook,
} from '../../supabase/functions/_shared/series'

const record = (id: string, title: string, opts: { author?: string; year?: string; planned?: string; series?: [string, string?]; carrier?: string; isbn?: string } = {}) => `
<record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">
  <controlfield tag="001">${id}</controlfield>
  ${opts.isbn ? `<datafield tag="020" ind1=" " ind2=" "><subfield code="a">${opts.isbn}</subfield></datafield>` : ''}
  <datafield tag="041" ind1=" " ind2=" "><subfield code="a">ger</subfield></datafield>
  <datafield tag="100" ind1="1" ind2=" "><subfield code="a">${opts.author ?? 'Klüpfel, Volker'}</subfield></datafield>
  <datafield tag="245" ind1="1" ind2="0"><subfield code="a">${title}</subfield></datafield>
  ${opts.planned ? `<datafield tag="263" ind1=" " ind2=" "><subfield code="a">${opts.planned}</subfield></datafield>` : ''}
  ${opts.year ? `<datafield tag="264" ind1=" " ind2="1"><subfield code="c">${opts.year}</subfield></datafield>` : ''}
  <datafield tag="336" ind1=" " ind2=" "><subfield code="a">Text</subfield></datafield>
  <datafield tag="338" ind1=" " ind2=" "><subfield code="a">${opts.carrier ?? 'Band'}</subfield></datafield>
  ${opts.series ? `<datafield tag="490" ind1="1" ind2=" "><subfield code="a">${opts.series[0]}</subfield>${opts.series[1] ? `<subfield code="v">${opts.series[1]}</subfield>` : ''}</datafield>` : ''}
</record>`

const book = (title: string, extra: Partial<SeriesBook> = {}): SeriesBook => ({ id: title, title, authors: ['Volker Klüpfel'], language: 'ger', ...extra })

describe('series names', () => {
  it('reads volume numbers', () => {
    expect(parseVolume('4')).toBe(4)
    expect(parseVolume('Bd. 12')).toBe(12)
    expect(parseVolume('HM436-2')).toBeUndefined()
  })

  it('reads series statements', () => {
    expect(parseSeriesStatement('Kluftinger-Krimi ; 5')).toEqual({ name: 'Kluftinger-Krimi', volume: 5 })
    expect(parseSeriesStatement('Harry Potter, Book 4')).toEqual({ name: 'Harry Potter', volume: 4 })
    expect(parseSeriesStatement('Die Unverbesserlichen')).toEqual({ name: 'Die Unverbesserlichen', volume: undefined })
  })

  it('finds series named in titles', () => {
    expect(seriesFromTitle('Der große Coup des Monsieur Lipaire (Die Unverbesserlichen 1)')).toEqual({ name: 'Die Unverbesserlichen', volume: 1 })
    expect(seriesFromTitle('Die Unverbesserlichen, Band 2')).toEqual({ name: 'Die Unverbesserlichen', volume: 2 })
    expect(seriesFromTitle('Kluftinger 5: Seegrund')).toEqual({ name: 'Kluftinger', volume: 5 })
    expect(seriesFromTitle('Erntedank')).toBeNull()
    expect(seriesFromTitle('1984')).toBeNull()
  })

  it('treats spellings of one series alike', () => {
    expect(seriesKey('Kluftinger-Krimis')).toBe(seriesKey('Kluftinger Krimi'))
    expect(seriesKey('Die Unverbesserlichen')).toBe('unverbesserlichen')
  })

  it('leaves out publisher series', () => {
    expect(isReadingSeries({ name: 'Piper', volume: 30301 })).toBe(false)
    expect(isReadingSeries({ name: 'Weltbild-SammlerEditionen' })).toBe(false)
    expect(isReadingSeries({ name: 'Lonely planet' })).toBe(false)
    expect(isReadingSeries({ name: 'Kluftinger-Krimis', volume: 14 })).toBe(true)
  })
})

describe('DNB records', () => {
  it('reads title, author, year, ISBN and series', () => {
    const xml = `<records>${record('1', 'Blendwerk', { year: 'Oktober 2026', series: ['Kluftinger-Krimis', '14'], isbn: '9783550202643' })}
      ${record('2', 'Erntedank', { year: '2013', series: ['Piper', '30301'] })}
      ${record('3', 'Blendwerk', { year: '2026', carrier: 'Audiodisk' })}
      ${record('4', 'Mord &amp; Totschlag', { planned: '202704' })}</records>`
    const books = parseDnbRecords(xml)
    expect(books).toHaveLength(3)
    expect(books[0]).toEqual({ id: 'dnb:1', title: 'Blendwerk', authors: ['Volker Klüpfel'], year: 2026, isbn: '9783550202643', language: 'ger', series: { name: 'Kluftinger-Krimis', volume: 14 } })
    expect(books[1].series).toBeUndefined()
    expect(books[2]).toMatchObject({ title: 'Mord & Totschlag', year: 2027 })
  })
})

describe('new volumes', () => {
  const owned = [
    book('Affenhitze', { series: { name: 'Kluftinger-Krimis', volume: 12 }, year: 2023 }),
    book('Lückenbüßer', { series: { name: 'Kluftinger-Krimi', volume: 13 }, year: 2025 }),
    book('Der Sound Code', { series: { name: 'Top secret' } }),
  ]

  it('collects series with two or more books', () => {
    const series = collectedSeries(owned)
    expect(series).toHaveLength(1)
    expect(series[0]).toMatchObject({ name: 'Kluftinger-Krimis', lastVolume: 13, lastYear: 2025, authorKey: 'klupfel' })
    expect(dnbSeriesQuery(series[0])).toBe('tit="Kluftinger" and tit="Krimis" and per="Klüpfel" and mat=books sortBy jhr/sort.descending')
  })

  it('does not count two editions of one book as a series', () => {
    expect(collectedSeries([owned[0], { ...owned[0], id: 'other edition' }])).toHaveLength(0)
  })

  it('reports later, recent volumes once, and nothing the reader owns', () => {
    const [series] = collectedSeries(owned)
    const now = new Date('2026-12-13')
    const candidates = [
      book('Blendwerk', { id: 'dnb:1', series: { name: 'Kluftinger-Krimis', volume: 14 }, year: 2026, isbn: '9783550202643' }),
      book('Blendwerk', { id: 'dnb:5', series: { name: 'Kluftinger-Krimis', volume: 14 }, year: 2027, isbn: '9783548000000' }),
      book('Lückenbüßer', { id: 'dnb:2', series: { name: 'Kluftinger-Krimis', volume: 13 }, year: 2025 }),
      book('Milchgeld', { id: 'dnb:3', series: { name: 'Kluftinger-Krimis', volume: 1 }, year: 2026 }),
      book('Fremder Fall', { id: 'dnb:4', authors: ['Anna Andere'], series: { name: 'Kluftinger-Krimis', volume: 15 }, year: 2027 }),
      book('Nächster', { id: 'dnb:6', series: { name: 'Kluftinger-Krimis', volume: 15 }, year: 2027, language: 'jpn' }),
    ]
    expect(newVolumes(series, candidates, owned, now).map((b) => b.id)).toEqual(['dnb:1'])
  })

  it('leaves out volumes that are more than a year old', () => {
    const [series] = collectedSeries(owned.map((b) => ({ ...b, series: { name: 'Kluftinger-Krimis', volume: (b.series?.volume ?? 0) - 5 } })))
    const old = book('Lückenbüßer', { id: 'dnb:2', series: { name: 'Kluftinger-Krimis', volume: 13 }, year: 2024 })
    expect(newVolumes(series, [old], owned, new Date('2026-12-13'))).toEqual([])
  })
  it('does not take a reissue of an old volume for a new one', () => {
    const [series] = collectedSeries(owned)
    const now = new Date('2026-12-13')
    const reissue = book('Rauhnacht (Kluftinger-Krimis 15)', { id: 'dnb:7', series: { name: 'Kluftinger-Krimis', volume: 15 }, year: 2026 })
    const original = book('Rauhnacht', { id: 'dnb:8', year: 2009 })
    expect(newVolumes(series, [reissue, original], owned, now)).toEqual([])
    expect(reissued(reissue, [original], now)).toBe(true)
    expect(reissued(reissue, [reissue], now)).toBe(false)
    expect(dnbWorkQuery(reissue)).toBe('tit="Rauhnacht" and per="Klüpfel" and mat=books')
  })
})
