import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchDescription, readUrl, shopUrls, type Description } from '../api/openLibrary'
import { shelfLabel } from '../library/labels'
import { bookLanguageLabel } from '../library/languages'
import type { Library } from '../library/useLibrary'
import type { Book, ReadingStatus } from '../types'
import { Cover } from './Cover'

const STATUSES: ReadingStatus[] = ['read', 'reading', 'wantToRead']

interface Props {
  book: Book
  library: Library
  onClose: () => void
  onAdded: (message: string) => void
  /** 'book' shows the details as an opened book over the 3D room. */
  variant?: 'dialog' | 'book'
  /** Called instead of following the link, so the room can animate first. */
  onRead?: (url: string) => void
}

export function BookDetail({ book, library, onClose, onAdded, variant = 'dialog', onRead }: Props) {
  const { t, i18n } = useTranslation()
  const languageLabel = bookLanguageLabel(book.language, book.languages, i18n.language)
  const [description, setDescription] = useState<Description | null | undefined>(undefined)
  const entry = library.books.find((b) => b.id === book.id)
  const shops = shopUrls(book)
  const read = readUrl(book)

  useEffect(() => {
    const controller = new AbortController()
    fetchDescription(book, controller.signal).then(setDescription).catch(() => setDescription(null))
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const add = () => {
    const shelf = library.addBook(book)
    onAdded(shelf ? t('book.addedToShelf', { shelf: shelfLabel(shelf, t) }) : t('book.addedUnsorted'))
  }

  const header = (
    <div className="detail-top">
      <Cover book={book} size="L" />
      <div className="detail-info">
        <h2>{book.title}</h2>
        <p className="authors">{book.authors.join(', ') || t('book.unknownAuthor')}</p>
        <p className="muted">
          {[book.year, book.pages && t('book.pages', { count: book.pages }), book.isbn && `ISBN ${book.isbn}`].filter(Boolean).join(' · ')}
        </p>
        <div className="badges">
          {languageLabel && <span className="lang-badge" title={t('book.language')}>{languageLabel}</span>}
          {book.freeToRead && <span className="badge">{t('book.free')}</span>}
        </div>
      </div>
    </div>
  )

  const descriptionBlock = (
    <div className="description">
      {description === undefined && <p>{t('book.loadingDescription')}</p>}
      {description === null && <p>{t('book.noDescription')}</p>}
      {description && <p>{description.text}</p>}
      {description?.fromWork && <p className="muted small">{t('book.descriptionFromWork')}</p>}
    </div>
  )

  const actions = (
    <div className="actions">
      {read && onRead ? (
        <button type="button" className="primary" onClick={() => onRead(read)}>{t('book.read')}</button>
      ) : read ? (
        <a className="button primary" href={read} target="_blank" rel="noreferrer">{t('book.read')}</a>
      ) : (
        <span className="button disabled">{t('book.notFree')}</span>
      )}
      <a className="button" href={shops.galaxus} target="_blank" rel="noreferrer">{t('book.buy')} Galaxus</a>
      <a className="button" href={shops.orellFuessli} target="_blank" rel="noreferrer">{t('book.buy')} Orell Füssli</a>
    </div>
  )

  const controls = entry ? (
    <div className="library-controls">
      <fieldset className="status-toggle">
        <legend>{t('status.label')}</legend>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            className={`chip status-${s} ${entry.status === s ? 'active' : ''}`}
            aria-pressed={entry.status === s}
            onClick={() => library.setStatus(book.id, entry.status === s ? 'none' : s)}
          >
            {t(`status.${s}`)}
          </button>
        ))}
      </fieldset>
      <label className="shelf-select">
        <span>{t('book.shelf')}</span>
        <select value={entry.shelfId ?? ''} onChange={(e) => library.moveBook(book.id, e.target.value || null)}>
          {library.shelves.map((s) => <option key={s.id} value={s.id}>{shelfLabel(s, t)}</option>)}
          <option value="">{t('library.unsorted')}</option>
        </select>
      </label>
      <button type="button" className="link danger" onClick={() => { library.removeBook(book.id); onClose() }}>
        {t('book.remove')}
      </button>
    </div>
  ) : (
    <button type="button" className="primary wide" onClick={add}>{t('book.add')}</button>
  )

  if (variant === 'book') {
    return (
      <div className="open-book-overlay" onClick={onClose}>
        <article className="open-book" role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
          <div className="page page-left">
            {header}
            {actions}
          </div>
          <div className="page page-right">
            <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>
            {descriptionBlock}
            {controls}
          </div>
        </article>
      </div>
    )
  }

  return (
    <div className="overlay" onClick={onClose}>
      <article className="detail" role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>
        {header}
        {descriptionBlock}
        {actions}
        {controls}
      </article>
    </div>
  )
}
