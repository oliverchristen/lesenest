import { describe, expect, it } from 'vitest'
import { notOwned } from './useSeriesNews'
import type { SeriesNews } from '../backend/types'
import type { Book } from '../types'

const book = (id: string, title: string): Book => ({ id, title, authors: ['Volker Klüpfel'], subjects: [], languages: [], freeToRead: false })
const news = (id: string, title: string): SeriesNews => ({ id, seriesName: 'Kluftinger-Krimis', book: book(id, title), foundAt: '2026-12-13', seen: false })

describe('notOwned', () => {
  it('drops new volumes the reader has added meanwhile, in any edition', () => {
    const items = [news('dnb:1', 'Blendwerk'), news('dnb:2', 'Lückenbüßer'), news('dnb:3', 'Rauhnacht')]
    const library = [book('dnb:1', 'Blendwerk'), book('/works/OL9W', 'Lückenbüßer: Kluftingers neuer Fall')]
    expect(notOwned(items, library).map((n) => n.id)).toEqual(['dnb:3'])
  })
})
