import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import { MAX_SIMILAR, knownSimilarBooks, loadSimilarBooks, type Similar } from '../suggestions/similar'
import { workKey } from '../suggestions/taste'
import type { Book } from '../types'
import { BookRow } from './BookRow'

/** What the row needs from the app around the book details. */
export interface SimilarAccess {
  /** Works the reader dismissed (see workKey). */
  dismissed: Set<string>
  onOpen: (book: Book) => void
}

interface Props extends SimilarAccess {
  book: Book
  library: Library
}

/** Leafing quickly through books starts no searches. */
const WAIT_MS = 300

/**
 * The row «Similar books» in the details of a book. The search takes some seconds, longer when an AI picks the books for the first time, so empty covers hold the place;
 * the row goes away when there are too few good matches. Mount it with the book's id as key.
 */
export function SimilarBooks({ book, library, dismissed, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const [similar, setSimilar] = useState<Similar | 'failed' | undefined>(() => knownSimilarBooks(book, i18n.language))
  const loading = similar === undefined

  useEffect(() => {
    if (!loading) return
    let current = true
    const timer = setTimeout(() => {
      const skip = new Set([...dismissed, ...library.books.map(workKey)])
      loadSimilarBooks(book, i18n.language, skip).then((found) => current && setSimilar(found), () => current && setSimilar('failed'))
    }, WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // Books added or dismissed meanwhile are left out below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  if (similar === undefined) {
    return (
      <section className="similar-books book-row" aria-busy="true">
        <h2>{t('book.similar')}</h2>
        <div className="row-scroll" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => <div key={i} className="row-item for-you-placeholder"><div className="cover" /></div>)}
        </div>
        <p className="sr-only" role="status">{t('book.similarLoading')}</p>
      </section>
    )
  }
  if (similar === 'failed') {
    return (
      <section className="similar-books book-row">
        <h2>{t('book.similar')}</h2>
        <p className="muted small">{t('book.similarFailed')} <button type="button" className="link" onClick={() => setSimilar(undefined)}>{t('book.similarRetry')}</button></p>
      </section>
    )
  }
  const owned = new Set(library.books.map(workKey))
  const shown = similar.books.filter((b) => !library.has(b.id) && !owned.has(workKey(b)) && !dismissed.has(workKey(b))).slice(0, MAX_SIMILAR)
  return (
    <div className="similar-books">
      <BookRow title={t('book.similar')} books={shown} onOpen={onOpen} />
      {similar.byAi && shown.length > 0 && <p className="muted small">{t('book.similarByAi')}</p>}
    </div>
  )
}
