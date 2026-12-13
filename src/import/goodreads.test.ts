import { describe, expect, it } from 'vitest'
import { NotGoodreadsError, parseCsv, parseGoodreads } from './goodreads'

const HEADER = 'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies'

describe('parseCsv', () => {
  it('keeps commas, quotes and line breaks inside quoted fields', () => {
    expect(parseCsv('a,"b, c","say ""hi""\nthere"\r\nd,,e\n')).toEqual([
      ['a', 'b, c', 'say "hi"\nthere'],
      ['d', '', 'e'],
    ])
  })
})

describe('parseGoodreads', () => {
  it('reads shelves, ratings, dates and the ISBN written as a formula', () => {
    const csv = [
      HEADER,
      '2767052,"The Hunger Games (The Hunger Games, #1)",Suzanne Collins,"Collins, Suzanne",,"=""0439023483""","=""9780439023481""",5,4.33,Scholastic,Hardcover,374,2008,2008,2024/03/17,2023/12/01,,,read,"Loved it, really",,,1,0',
      '1,Tschick,Wolfgang Herrndorf,"Herrndorf, Wolfgang",,"=""""","=""""",0,4.0,Rowohlt,Paperback,,2010,,,2024/01/05,to-read,to-read (#1),to-read,,,,0,0',
      '2,Momo,Michael Ende,"Ende, Michael","Michael Ende, Roswitha Quadflieg","=""3522202600""","=""""",3,4.2,,,,,,,2024/02/02,currently-reading,,currently-reading,,,,0,0',
    ].join('\n')
    const [hunger, tschick, momo] = parseGoodreads(csv)
    expect(hunger).toEqual({
      goodreadsId: '2767052',
      title: 'The Hunger Games (The Hunger Games, #1)',
      authors: ['Suzanne Collins'],
      isbn: '9780439023481',
      rating: 5,
      status: 'read',
      readAt: '2024-03-17',
      addedAt: '2023-12-01T12:00:00.000Z',
      pages: 374,
      year: 2008,
    })
    expect(tschick).toMatchObject({ title: 'Tschick', status: 'wantToRead', year: 2010 })
    expect(tschick.isbn).toBeUndefined()
    expect(tschick.rating).toBeUndefined()
    // An ISBN-10 becomes ISBN-13; additional authors are added once.
    expect(momo).toMatchObject({ isbn: '9783522202602', status: 'reading', rating: 3, authors: ['Michael Ende', 'Roswitha Quadflieg'] })
  })

  it('rejects files that are no Goodreads export', () => {
    expect(() => parseGoodreads('Title,Author\nMomo,Ende')).toThrow(NotGoodreadsError)
    expect(() => parseGoodreads('')).toThrow(NotGoodreadsError)
  })
})
