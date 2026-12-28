import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import { loadSimilarBooks } from '../suggestions/similar'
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
const WAIT_MS = 500

/** The row «Similar books» in the details of a book. Nothing is shown until enough good matches are found. */
export function SimilarBooks({ book, library, dismissed, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const [books, setBooks] = useState<Book[]>([])

  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      const skip = new Set([...dismissed, ...library.books.map(workKey)])
      loadSimilarBooks(book, i18n.language, skip).then((found) => current && setBooks(found)).catch(() => {})
    }, WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // Mounted with the book's id as key; books added or dismissed meanwhile are left out below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const owned = new Set(library.books.map(workKey))
  const shown = books.filter((b) => !library.has(b.id) && !owned.has(workKey(b)) && !dismissed.has(workKey(b)))
  return <div className="similar-books"><BookRow title={t('book.similar')} books={shown} onOpen={onOpen} /></div>
}
