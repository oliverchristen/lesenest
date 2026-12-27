import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { knownDescription, loadDescription, readUrl, shopUrls, type Description } from '../api/openLibrary'
import { shelfLabel } from '../library/labels'
import { bookLanguageLabel } from '../library/languages'
import type { Library } from '../library/useLibrary'
import type { Book, ReadingStatus } from '../types'
import { Cover } from './Cover'
import { StarRating } from './StarRating'
import { bookBirthday } from '../eggs/eggs'
import { useCloseOnBack, useSwipeDown } from '../ui/useDismiss'
import { useMediaQuery } from '../ui/useMediaQuery'

const STATUSES: ReadingStatus[] = ['read', 'reading', 'wantToRead']
/** Longer descriptions start folded in the dialog, so the actions stay in view. */
const FOLD_AFTER = 360

interface Props {
  book: Book
  library: Library
  onClose: () => void
  onAdded: (message: string) => void
  /** 'book' shows the details as an opened book over the 3D room. */
  variant?: 'dialog' | 'book'
  /** Called instead of following the link, so the room can animate first. */
  onRead?: (url: string) => void
  /** The book is a suggestion: the reader can dismiss it for good. */
  onDismiss?: () => void
}

const External = () => (
  <svg className="external" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
)

export function BookDetail({ book, library, onClose, onAdded, variant = 'dialog', onRead, onDismiss }: Props) {
  const { t, i18n } = useTranslation()
  const languageLabel = bookLanguageLabel(book.language, book.languages, i18n.language)
  // Usually prefetched while the book was on screen, so the text is there when the details open.
  const [loaded, setLoaded] = useState<{ id: string; description: Description | null } | null>(null)
  const description = loaded?.id === book.id ? loaded.description : knownDescription(book)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const expanded = expandedId === book.id
  const entry = library.books.find((b) => b.id === book.id)
  const shops = shopUrls(book)
  const read = readUrl(book)
  const sheet = useRef<HTMLElement>(null)
  const spread = useRef<HTMLDivElement>(null)
  // Where the details come up as a sheet or a single page from the bottom (see index.css).
  const narrow = useMediaQuery(variant === 'book' ? '(max-width: 760px)' : '(max-width: 600px)')
  useCloseOnBack(onClose)
  useSwipeDown(sheet, variant === 'book' ? spread : null, narrow, onClose)

  useEffect(() => {
    let current = true
    const id = book.id
    loadDescription(book)
      .then((d) => current && setLoaded({ id, description: d }))
      .catch(() => current && setLoaded({ id, description: null }))
    return () => {
      current = false
    }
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

  // A book that moved in on this day, years ago, celebrates its birthday.
  const [today] = useState(() => new Date())
  const birthday = entry ? bookBirthday(entry.addedAt, today) : null
  const facts = [book.year, book.pages && t('book.pages', { count: book.pages })].filter(Boolean)

  const header = (
    <div className="detail-top">
      <Cover book={book} size="L" />
      <div className="detail-info">
        <h2>{book.title}</h2>
        <p className="authors">{book.authors.join(', ') || t('book.unknownAuthor')}</p>
        {facts.length > 0 && <p className="facts">{facts.join(' · ')}</p>}
        {birthday !== null && <p className="book-birthday">{t('eggs.birthday', { count: birthday })}</p>}
        <div className="badges">
          {languageLabel && <span className="lang-badge" title={t('book.language')}>{languageLabel}</span>}
          {book.freeToRead
            ? <span className="badge">{t('book.free')}</span>
            : <span className="badge badge-quiet">{t('book.notFree')}</span>}
          {entry && <span className="badge badge-owned">✓ {t('book.inLibrary')}</span>}
        </div>
        {book.isbn && <p className="isbn">ISBN {book.isbn}</p>}
      </div>
    </div>
  )

  const readButton = read && (onRead
    ? <button type="button" className="read-button" onClick={() => onRead(read)}>{t('book.read')}</button>
    : <a className="button read-button" href={read} target="_blank" rel="noreferrer">{t('book.read')} <External /></a>)

  const primary = (!entry || readButton) && (
    <div className="detail-primary">
      {!entry && <button type="button" className="primary" onClick={add}>{t('book.add')}</button>}
      {readButton}
      {!entry && onDismiss && <button type="button" className="link detail-dismiss" onClick={onDismiss}>{t('forYou.dismissShort')}</button>}
    </div>
  )

  const foldable = variant === 'dialog' && !!description && description.text.length > FOLD_AFTER
  const descriptionBlock = (
    <div className="description">
      {description === undefined && <p className="muted">{t('book.loadingDescription')}</p>}
      {description === null && <p className="muted">{t('book.noDescription')}</p>}
      {description && <p className={foldable && !expanded ? 'folded' : undefined}>{description.text}</p>}
      {foldable && (
        <button type="button" className="link more" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : book.id)}>
          {expanded ? t('book.showLess') : t('book.showMore')}
        </button>
      )}
      {description?.fromWork && <p className="muted small">{t('book.descriptionFromWork')}</p>}
    </div>
  )

  const shopsBlock = (
    <div className="shops">
      <p className="shops-label">{t('book.buy')}</p>
      <div className="shop-links">
        <a className="button" href={shops.galaxus} target="_blank" rel="noreferrer">Galaxus <External /></a>
        <a className="button" href={shops.orellFuessli} target="_blank" rel="noreferrer">Orell Füssli <External /></a>
      </div>
    </div>
  )

  const controls = entry && (
    <div className="library-controls">
      <fieldset className="status-toggle">
        <legend>{t('status.label')}</legend>
        <div className="segments">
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
        </div>
      </fieldset>
      <StarRating rating={entry.rating} onRate={(rating) => library.setRating(book.id, rating)} />
      {entry.status === 'read' && entry.readAt && (
        <p className="read-at muted">{t('rating.readAt', { date: new Date(`${entry.readAt}T12:00:00`).toLocaleDateString(i18n.language, { dateStyle: 'long' }) })}</p>
      )}
      <label className="shelf-select">
        <span>{t('book.shelf')}</span>
        <select value={entry.shelfId ?? ''} onChange={(e) => library.moveBook(book.id, e.target.value || null)}>
          {library.shelves.map((s) => <option key={s.id} value={s.id}>{shelfLabel(s, t)}</option>)}
          <option value="">{t('library.unsorted')}</option>
        </select>
      </label>
    </div>
  )

  const remove = entry && (
    <button type="button" className="link link-danger detail-remove" onClick={() => { library.removeBook(book.id); onClose() }}>
      {t('book.remove')}
    </button>
  )

  const close = <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>

  if (variant === 'book') {
    return (
      <div className="open-book-overlay" onClick={onClose}>
        <article ref={sheet} className="open-book" role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
          {close}
          <div ref={spread} className="open-book-spread">
            <div className="page page-left">
              {header}
              {primary}
              {controls}
            </div>
            <div className="page page-right">
              {descriptionBlock}
              {shopsBlock}
              {remove}
            </div>
          </div>
        </article>
      </div>
    )
  }

  return (
    <div className="overlay" onClick={onClose}>
      <article ref={sheet} className={`detail ${entry ? 'detail-owned' : ''}`} role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
        {close}
        {header}
        {controls}
        {descriptionBlock}
        {shopsBlock}
        {remove}
        {primary}
      </article>
    </div>
  )
}
