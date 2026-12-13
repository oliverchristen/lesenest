import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SeriesNewsState } from '../series/useSeriesNews'
import type { Book } from '../types'
import { Cover } from './Cover'

/** New volumes of the reader's series, above the library. Showing them clears the dot on the tab. */
export function SeriesNewsPanel({ news, onOpen }: { news: SeriesNewsState; onOpen: (book: Book) => void }) {
  const { t } = useTranslation()
  const { items, unseen, isNew, markSeen, dismiss } = news
  const [thisYear] = useState(() => new Date().getFullYear())

  useEffect(() => {
    if (!unseen) return
    const id = setTimeout(markSeen, 1500)
    return () => clearTimeout(id)
  }, [unseen, markSeen])

  if (!items.length) return null

  return (
    <section className="series-news" aria-labelledby="series-news-title">
      <h2 id="series-news-title">{t('series.title')}</h2>
      <div className="row-scroll">
        {items.map((item) => {
          const { id, book, seriesName } = item
          return (
          <div key={id} className="series-news-item">
            <button type="button" className="row-item" onClick={() => onOpen(book)} title={book.title}>
              <Cover book={book} />
              {isNew(item) && <span className="series-new-badge">{t('series.new')}</span>}
              <span className="row-title">{book.title}</span>
              <span className="row-author">
                {book.series?.volume ? `${seriesName} · ${t('series.volume', { volume: book.series.volume })}` : seriesName}
              </span>
              {book.year && <span className="row-author">{book.year > thisYear ? t('series.announced', { year: book.year }) : book.year}</span>}
            </button>
            <button type="button" className="series-dismiss" onClick={() => dismiss(id)} aria-label={t('series.dismiss', { title: book.title })} title={t('series.dismiss', { title: book.title })}>×</button>
          </div>
          )
        })}
      </div>
    </section>
  )
}
