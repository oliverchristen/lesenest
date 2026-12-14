import { useEffect } from 'react'
import { prefetchDescriptions } from '../api/openLibrary'
import type { Book } from '../types'
import { Cover } from './Cover'

/** Horizontal, scrollable row of covers. */
export function BookRow({ title, books, onOpen }: { title: string; books: Book[]; onOpen: (book: Book) => void }) {
  const ids = books.map((b) => b.id).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => prefetchDescriptions(books.slice(0, 6)), [ids])
  if (!books.length) return null
  return (
    <section className="book-row">
      <h2>{title}</h2>
      <div className="row-scroll">
        {books.map((book) => (
          <button key={book.id} type="button" className="row-item" onClick={() => onOpen(book)} title={book.title}>
            <Cover book={book} />
            <span className="row-title">{book.title}</span>
            <span className="row-author">{book.authors[0] ?? ''}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
